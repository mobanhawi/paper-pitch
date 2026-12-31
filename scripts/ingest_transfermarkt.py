#!/usr/bin/env python3
"""Ingest active real-world footballers from open Transfermarkt CSV datasets.

Produces a compact, deterministic committed dataset at
`scripts/data/transfermarkt_2026.json` consumed by `scripts/build_players.py`.

Calibration goals:
- Preserve curated stars/legends in the base catalog (build_players.py keeps
  curated OVRs and multi-era variants untouched).
- Calibrate newly ingested active players on a realistic non-inflated bell curve
  (70..87 OVR, reserving 88..95 for curated world icons and legends).
- Derive distinct role/physicality/footedness/age-aware attributes so players
  have genuine tactical archetypes rather than flat cloned stats.
- Produce clean Arabic `nameAr` for every player (native Arabic from
  `name_in_home_country` when available, else curated map, else football-aware
  phonetic transliteration).
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT_PATH = ROOT / "scripts" / "data" / "transfermarkt_2026.json"
DEFAULT_AR_NAMES_PATH = ROOT / "scripts" / "data" / "ar_names_map.json"

# Canonical club names matching El Tashkeela's league pools and chemistry groups
CLUB_CANONICAL_MAP: dict[str, str] = {
    # Premier League
    "arsenal fc": "Arsenal",
    "aston villa": "Aston Villa",
    "afc bournemouth": "Bournemouth",
    "brentford fc": "Brentford",
    "brighton & hove albion": "Brighton",
    "burnley fc": "Burnley",
    "chelsea fc": "Chelsea",
    "crystal palace": "Crystal Palace",
    "everton fc": "Everton",
    "fulham fc": "Fulham",
    "ipswich town": "Ipswich Town",
    "leeds united": "Leeds United",
    "leicester city": "Leicester City",
    "liverpool fc": "Liverpool",
    "manchester city": "Manchester City",
    "manchester united": "Manchester United",
    "newcastle united": "Newcastle United",
    "nottingham forest": "Nottingham Forest",
    "southampton fc": "Southampton",
    "sunderland afc": "Sunderland",
    "tottenham hotspur": "Tottenham",
    "west ham united": "West Ham",
    "wolverhampton wanderers": "Wolves",
    # La Liga
    "athletic bilbao": "Athletic Bilbao",
    "atlético de madrid": "Atlético Madrid",
    "atletico de madrid": "Atlético Madrid",
    "ca osasuna": "Osasuna",
    "celta de vigo": "Celta Vigo",
    "deportivo alavés": "Alavés",
    "elche cf": "Elche",
    "fc barcelona": "Barcelona",
    "getafe cf": "Getafe",
    "girona fc": "Girona",
    "levante ud": "Levante",
    "rcd espanyol barcelona": "Espanyol",
    "rcd mallorca": "Mallorca",
    "rayo vallecano": "Rayo Vallecano",
    "real betis balompié": "Real Betis",
    "real madrid": "Real Madrid",
    "real oviedo": "Real Oviedo",
    "real sociedad": "Real Sociedad",
    "sevilla fc": "Sevilla",
    "ud las palmas": "Las Palmas",
    "valencia cf": "Valencia",
    "villarreal cf": "Villarreal",
    # Serie A
    "ac milan": "AC Milan",
    "acf fiorentina": "Fiorentina",
    "as roma": "AS Roma",
    "atalanta bc": "Atalanta",
    "bologna fc 1909": "Bologna",
    "cagliari calcio": "Cagliari",
    "como 1907": "Como",
    "genoa cfc": "Genoa",
    "hellas verona": "Hellas Verona",
    "inter milan": "Inter Milan",
    "juventus fc": "Juventus",
    "parma calcio 1913": "Parma",
    "pisa sporting club": "Pisa",
    "ss lazio": "Lazio",
    "ssc napoli": "Napoli",
    "torino fc": "Torino",
    "udinese calcio": "Udinese",
    "us cremonese": "Cremonese",
    "us lecce": "Lecce",
    "us sassuolo": "Sassuolo",
    # Bundesliga
    "1.fc heidenheim 1846": "Heidenheim",
    "1.fc köln": "FC Köln",
    "1.fc union berlin": "Union Berlin",
    "1.fsv mainz 05": "Mainz 05",
    "bayer 04 leverkusen": "Bayer Leverkusen",
    "bayern munich": "Bayern Munich",
    "borussia dortmund": "Borussia Dortmund",
    "borussia mönchengladbach": "Borussia M'gladbach",
    "eintracht frankfurt": "Eintracht Frankfurt",
    "fc augsburg": "Augsburg",
    "fc st. pauli": "St. Pauli",
    "hamburger sv": "Hamburger SV",
    "rb leipzig": "RB Leipzig",
    "sc freiburg": "SC Freiburg",
    "sv werder bremen": "Werder Bremen",
    "tsg 1899 hoffenheim": "Hoffenheim",
    "vfb stuttgart": "VfB Stuttgart",
    "vfl wolfsburg": "VfL Wolfsburg",
    # Ligue 1
    "aj auxerre": "Auxerre",
    "angers sco": "Angers",
    "as monaco": "AS Monaco",
    "fc lorient": "Lorient",
    "fc metz": "Metz",
    "fc nantes": "Nantes",
    "fc toulouse": "Toulouse",
    "le havre ac": "Le Havre",
    "losc lille": "Lille",
    "ogc nice": "OGC Nice",
    "olympique lyon": "Olympique Lyon",
    "olympique marseille": "Olympique Marseille",
    "paris fc": "Paris FC",
    "paris saint-germain": "PSG",
    "rc lens": "RC Lens",
    "rc strasbourg alsace": "Strasbourg",
    "stade brestois 29": "Brest",
    "stade rennais fc": "Rennes",
    # Major European / UCL / World Clubs
    "ajax amsterdam": "Ajax",
    "psv eindhoven": "PSV Eindhoven",
    "feyenoord rotterdam": "Feyenoord",
    "sl benfica": "Benfica",
    "fc porto": "FC Porto",
    "sporting cp": "Sporting CP",
    "galatasaray": "Galatasaray",
    "fenerbahce": "Fenerbahçe",
    "fenerbahçe": "Fenerbahçe",
    "besiktas jk": "Beşiktaş",
    "club brugge kv": "Club Brugge",
    "celtic fc": "Celtic",
    "rangers fc": "Rangers",
    "red bull salzburg": "RB Salzburg",
    "shakhtar donetsk": "Shakhtar Donetsk",
    "al-hilal sfc": "Al Hilal",
    "al-nassr fc": "Al Nassr",
    "al-ittihad club": "Al Ittihad",
    "al-ahli sfc": "Al Ahli Saudi",
    "al-qadsiah fc": "Al Qadsiah",
    "al-shabab fc": "Al Shabab",
    "al ahly fc": "Al Ahly",
    "zamalek sc": "Zamalek",
    "pyramids fc": "Pyramids FC",
    "inter miami cf": "Inter Miami",
    "cr flamengo": "Flamengo",
    "se palmeiras": "Palmeiras",
    "botafogo de futebol e regatas": "Botafogo",
    "ca river plate": "River Plate",
    "ca boca juniors": "Boca Juniors",
}

NATION_CANONICAL_MAP: dict[str, str] = {
    "korea, south": "South Korea",
    "cote d'ivoire": "Ivory Coast",
    "côte d'ivoire": "Ivory Coast",
    "dr congo": "DR Congo",
    "united states": "USA",
    "czech republic": "Czechia",
    "bosnia-herzegovina": "Bosnia",
    "north macedonia": "North Macedonia",
    "republic of ireland": "Ireland",
    "the gambia": "Gambia",
    "cape verde": "Cape Verde",
    "türkiye": "Turkey",
    "turkiye": "Turkey",
}

POSITION_MAP: dict[str, tuple[str, str]] = {
    "goalkeeper": ("GK", "GK"),
    "defender - centre-back": ("CB", "DEF"),
    "defender - left-back": ("LB", "DEF"),
    "defender - right-back": ("RB", "DEF"),
    "midfield - defensive midfield": ("CDM", "MID"),
    "midfield - central midfield": ("CM", "MID"),
    "midfield - attacking midfield": ("CAM", "MID"),
    "midfield - left midfield": ("LM", "MID"),
    "midfield - right midfield": ("RM", "MID"),
    "attack - left winger": ("LW", "FWD"),
    "attack - right winger": ("RW", "FWD"),
    "attack - centre-forward": ("ST", "FWD"),
    "attack - second striker": ("CF", "FWD"),
    "defender": ("CB", "DEF"),
    "midfield": ("CM", "MID"),
    "attack": ("ST", "FWD"),
}

COMP_OVR_BONUS: dict[str, float] = {
    "GB1": 1.8,
    "ES1": 1.4,
    "IT1": 1.1,
    "L1": 1.1,
    "FR1": 0.8,
    "PO1": 0.4,
    "NL1": 0.3,
    "TR1": 0.0,
    "BE1": 0.0,
    "BRA1": 0.1,
    "ARGC": 0.0,
    "MLS1": -0.3,
    "GB2": -0.2,
    "SC1": -0.2,
}

COMP_SCOPE_LABEL: dict[str, str] = {
    "GB1": "Premier League",
    "ES1": "La Liga",
    "IT1": "Serie A",
    "L1": "Bundesliga",
    "FR1": "Ligue 1",
    "PO1": "Liga Portugal",
    "NL1": "Eredivisie",
    "TR1": "Süper Lig",
    "BE1": "Pro League",
    "BRA1": "Brasileirão",
    "ARGC": "Liga Argentina",
    "MLS1": "MLS",
    "GB2": "Championship",
    "SC1": "Scottish Prem",
}

TOP5_COMPS = {"GB1", "ES1", "IT1", "L1", "FR1"}
SECONDARY_COMPS = {"PO1", "NL1", "TR1", "BE1", "BRA1", "ARGC", "MLS1", "GB2", "SC1"}
ARAB_PRIORITY_NATIONS = {"Egypt", "Morocco", "Algeria", "Tunisia", "Saudi Arabia", "Jordan", "Iraq"}

AR_RE = re.compile(r"[\u0600-\u06ff]")

# Common football name tokens for natural Arabic transliteration
AR_WORD_OVERRIDES: dict[str, str] = {
    "mohamed": "محمد",
    "mohammed": "محمد",
    "muhammad": "محمد",
    "ahmed": "أحمد",
    "ahmad": "أحمد",
    "omar": "عمر",
    "amr": "عمرو",
    "ali": "علي",
    "hassan": "حسن",
    "hussein": "حسين",
    "ibrahim": "إبراهيم",
    "ismail": "إسماعيل",
    "youssef": "يوسف",
    "yusuf": "يوسف",
    "mostafa": "مصطفى",
    "mustafa": "مصطفى",
    "mahmoud": "محمود",
    "karim": "كريم",
    "tarek": "طارق",
    "walid": "وليد",
    "khalid": "خالد",
    "khaled": "خالد",
    "samir": "سمير",
    "nabil": "نبيل",
    "hakim": "حكيم",
    "achraf": "أشرف",
    "ashraf": "أشرف",
    "sofyan": "سفيان",
    "soufiane": "سفيان",
    "riyad": "رياض",
    "bilal": "بلال",
    "amine": "أمين",
    "ayoub": "أيوب",
    "adam": "آدم",
    "rami": "رامي",
    "ramy": "رامي",
    "salem": "سالم",
    "saud": "سعود",
    "nasser": "ناصر",
    "hamza": "حمزة",
    "lucas": "لوكاس",
    "luis": "لويس",
    "carlos": "كارلوس",
    "diego": "دييجو",
    "gabriel": "جابرييل",
    "matheus": "ماتيوس",
    "mateo": "ماتيو",
    "matteo": "ماتيو",
    "marco": "ماركو",
    "marcos": "ماركوس",
    "marcus": "ماركوس",
    "david": "ديفيد",
    "daniel": "دانييل",
    "alex": "أليكس",
    "alexander": "ألكسندر",
    "alejandro": "أليخاندرو",
    "alessandro": "أليساندرو",
    "andrea": "أندريا",
    "andres": "أندريس",
    "antonio": "أنطونيو",
    "anthony": "أنتوني",
    "benjamin": "بنجامين",
    "bruno": "برونو",
    "christian": "كريستيان",
    "cristian": "كريستيان",
    "cristiano": "كريستيانو",
    "eduardo": "إدواردو",
    "emiliano": "إيميليانو",
    "enzo": "إنزو",
    "eric": "إيريك",
    "erik": "إيريك",
    "fabio": "فابيو",
    "federico": "فيديريكو",
    "felipe": "فيليبي",
    "fernando": "فرناندو",
    "florian": "فلوريان",
    "francesco": "فرانشيسكو",
    "francisco": "فرانسيسكو",
    "franco": "فرانكو",
    "hugo": "هوجو",
    "ivan": "إيفان",
    "jack": "جاك",
    "jacob": "جاكوب",
    "james": "جيمس",
    "jamie": "جيمي",
    "javier": "خافيير",
    "jean": "جان",
    "joao": "جواو",
    "joe": "جو",
    "joel": "جويل",
    "johan": "يوهان",
    "john": "جون",
    "jonathan": "جوناثان",
    "jordi": "جوردي",
    "jorge": "خورخي",
    "jose": "خوسيه",
    "josh": "جوش",
    "joshua": "جوشوا",
    "juan": "خوان",
    "julian": "جوليان",
    "julien": "جوليان",
    "kevin": "كيفن",
    "kieran": "كيران",
    "kyle": "كايل",
    "leandro": "لياندرو",
    "leo": "ليو",
    "leon": "ليون",
    "leonardo": "ليوناردو",
    "liam": "ليام",
    "lorenzo": "لورينزو",
    "luka": "لوكا",
    "luca": "لوكا",
    "luke": "لوك",
    "manuel": "مانويل",
    "marc": "مارك",
    "mario": "ماريو",
    "martin": "مارتن",
    "mason": "ماسون",
    "max": "ماكس",
    "michael": "مايكل",
    "miguel": "ميجيل",
    "mikel": "ميكيل",
    "nathan": "ناثان",
    "nico": "نيكو",
    "nicolas": "نيكولاس",
    "nicolo": "نيكولو",
    "niklas": "نيكلاس",
    "noah": "نوح",
    "oliver": "أوليفر",
    "oscar": "أوسكار",
    "pablo": "بابلو",
    "paolo": "باولو",
    "patrick": "باتريك",
    "paul": "بول",
    "paulo": "باولو",
    "pedro": "بيدرو",
    "rafael": "رافائيل",
    "raul": "راؤول",
    "ricardo": "ريكاردو",
    "riccardo": "ريكاردو",
    "robert": "روبرت",
    "roberto": "روبرتو",
    "rodrigo": "رودريجو",
    "ruben": "روبن",
    "ryan": "رايان",
    "sam": "سام",
    "samuel": "صامويل",
    "santiago": "سانتياجو",
    "sebastian": "سيباستيان",
    "sergio": "سيرجيو",
    "simon": "سيمون",
    "stefan": "ستيفان",
    "stephen": "ستيفن",
    "theo": "ثيو",
    "thomas": "توماس",
    "tiago": "تياجو",
    "thiago": "تياجو",
    "tim": "تيم",
    "tom": "توم",
    "tomas": "توماس",
    "victor": "فيكتور",
    "viktor": "فيكتور",
    "vinicius": "فينيسيوس",
    "william": "ويليام",
    "da": "دا",
    "de": "دي",
    "del": "ديل",
    "di": "دي",
    "dos": "دوس",
    "el": "ال",
    "al": "ال",
    "van": "فان",
    "von": "فون",
    "la": "لا",
    "le": "لو",
    "jr": "جونيور",
    "junior": "جونيور",
    "silva": "سيلفا",
    "santos": "سانتوس",
    "costa": "كوستا",
    "oliveira": "أوليفيرا",
    "pereira": "بيريرا",
    "ferreira": "فيريرا",
    "gomes": "جوميز",
    "gomez": "جوميز",
    "garcia": "جارسيا",
    "martinez": "مارتينيز",
    "rodriguez": "رودريجيز",
    "gonzalez": "جونزاليس",
    "fernandez": "فرنانديز",
    "lopez": "لوبيز",
    "sanchez": "سانشيز",
    "perez": "بيريز",
    "torres": "توريس",
    "morales": "موراليس",
    "alvarez": "ألفاريز",
    "ramirez": "راميريز",
    "mendes": "مينديز",
    "mendez": "مينديز",
    "souza": "سوزا",
    "lima": "ليما",
    "rocha": "روشا",
    "muller": "مولر",
    "schmidt": "شميدت",
    "weber": "فيبر",
    "meyer": "ماير",
    "wagner": "فاجنر",
    "becker": "بيكر",
    "hoffmann": "هوفمان",
    "smith": "سميث",
    "jones": "جونز",
    "williams": "ويليامز",
    "brown": "براون",
    "taylor": "تايلور",
    "wilson": "ويلسون",
    "johnson": "جونسون",
    "lewis": "لويس",
    "walker": "ووكر",
    "robinson": "روبنسون",
    "young": "يونج",
    "king": "كينج",
    "wright": "رايت",
    "scott": "سكوت",
    "green": "جرين",
    "adams": "آدامز",
    "baker": "بيكر",
    "nelson": "نيلسون",
    "hill": "هيل",
    "campbell": "كامبل",
    "mitchell": "ميتشل",
    "roberts": "روبرتس",
    "carter": "كارتر",
    "phillips": "فيليبس",
    "evans": "إيفانز",
    "turner": "تيرنر",
    "parker": "باركر",
    "collins": "كولينز",
    "edwards": "إدواردز",
    "stewart": "ستيوارت",
    "morris": "موريس",
    "murphy": "ميرفي",
    "cook": "كوك",
    "rogers": "روجرز",
    "morgan": "مورجان",
    "cooper": "كوبر",
    "bailey": "بايلي",
    "bell": "بيل",
    "ward": "وارد",
    "brooks": "بروكس",
    "gray": "جراي",
    "kelly": "كيلي",
    "wood": "وود",
    "bennett": "بينيت",
    "barnes": "بارنز",
    "ross": "روس",
    "henderson": "هندرسون",
    "coleman": "كولمان",
    "perry": "بيري",
    "powell": "باول",
    "hughes": "هيوز",
    "foster": "فوستر",
    "butler": "بتلر",
    "simmons": "سيمونز",
    "alexander": "ألكسندر",
    "russell": "راسل",
    "griffin": "جريفين",
    "hayes": "هايز",
    "ford": "فورد",
    "graham": "جراهام",
    "wallace": "والاس",
    "woods": "وودز",
    "cole": "كول",
    "west": "ويست",
    "jordan": "جوردان",
    "reynolds": "رينولدز",
    "fisher": "فيشر",
    "ellis": "إليس",
    "harrison": "هاريسون",
    "gibson": "جيبسون",
    "mcdonald": "ماكدونالد",
    "marshall": "مارشال",
    "ortiz": "أورتيز",
    "murray": "موراي",
    "freeman": "فريمان",
    "wells": "ويلز",
    "webb": "ويب",
    "simpson": "سيمبسون",
    "stevens": "ستيفنز",
    "tucker": "تاكر",
    "porter": "بورتر",
    "hunter": "هنتر",
    "hicks": "هيكس",
    "crawford": "كروفورد",
    "henry": "هنري",
    "boyd": "بويد",
    "kennedy": "كينيدي",
    "warren": "وارن",
    "dixon": "ديكسون",
    "ramos": "راموس",
    "reyes": "رييس",
    "burns": "بيرنز",
    "gordon": "جوردون",
    "shaw": "شو",
    "holmes": "هولمز",
    "rice": "رايس",
    "robertson": "روبرتسون",
    "hunt": "هانت",
    "black": "بلاك",
    "daniels": "دانييلز",
    "palmer": "بالمر",
    "mills": "ميلز",
    "nichols": "نيكولز",
    "grant": "جرانت",
    "knight": "نايت",
    "ferguson": "فيرجسون",
    "rose": "روز",
    "stone": "ستون",
    "hawkins": "هوكينز",
    "dunn": "دان",
    "perkins": "بيركنز",
    "hudson": "هدسون",
    "spencer": "سبنسر",
    "gardner": "جاردنر",
    "stephens": "ستيفنز",
    "payne": "باين",
    "pierce": "بيرس",
    "berry": "بيري",
    "matthews": "ماثيوز",
    "arnold": "أرنولد",
    "willis": "ويليس",
    "watkins": "واتكينز",
    "olson": "أولسون",
    "carroll": "كارول",
    "duncan": "دنكان",
    "snyder": "سنايدر",
    "hart": "هارت",
    "cunningham": "كانينجهام",
    "bradley": "برادلي",
    "lane": "لين",
    "andrews": "أندروز",
    "ruiz": "رويز",
    "harper": "هاربر",
    "fox": "فوكس",
    "riley": "رايلي",
    "armstrong": "أرمسترونج",
    "carpenter": "كاربنتر",
    "weaver": "ويفر",
    "greene": "جرين",
    "lawrence": "لورانس",
    "elliott": "إليوت",
    "chavez": "تشافيز",
    "sims": "سيمز",
    "austin": "أوستن",
    "peters": "بيترز",
    "kelley": "كيلي",
    "franklin": "فرانكلين",
    "lawson": "لوسون",
    "fields": "فيلدز",
    "gutierrez": "جوتيريز",
    "ryan": "رايان",
    "carr": "كار",
    "vasquez": "فاسكيز",
    "castillo": "كاستيو",
    "wheeler": "ويلر",
    "chapman": "تشابمان",
    "oliver": "أوليفر",
    "montgomery": "مونتجمري",
    "richards": "ريتشاردز",
    "williamson": "ويليامسون",
    "johnston": "جونستون",
    "banks": "بانكس",
    "bishop": "بيشوب",
    "mccoy": "ماكوي",
    "howell": "هاويل",
    "alvarez": "ألفاريز",
    "morrison": "موريسون",
    "hansen": "هانسن",
    "garza": "جارزا",
    "harvey": "هارفي",
    "little": "ليتل",
    "burton": "بيرتون",
    "stanley": "ستانلي",
    "nguyen": "نجوين",
    "george": "جورج",
    "jacobs": "جاكوبس",
    "reid": "ريد",
    "kim": "كيم",
    "fuller": "فولر",
    "lynch": "لينش",
    "dean": "دين",
    "gilbert": "جيلبرت",
    "garrett": "جاريت",
    "romero": "روميرو",
    "welch": "ويلش",
    "larson": "لارسون",
    "frazier": "فريزر",
    "burke": "بيرك",
    "hanson": "هانسون",
    "day": "داي",
    "mendoza": "ميندوزا",
    "moreno": "مورينو",
    "bowman": "بومان",
    "medina": "ميدينا",
    "fowler": "فاولر",
    "brewer": "بريور",
    "carlson": "كارلسون",
    "pearson": "بيرسون",
    "holland": "هولاند",
    "douglas": "دوجلاس",
    "fleming": "فليمنج",
    "jensen": "ينسن",
    "vargas": "فارجاس",
    "byrd": "بيرد",
    "davidson": "ديفيدسون",
    "hopkins": "هوبكنز",
    "may": "ماي",
    "terry": "تيري",
    "herrera": "هيريرا",
    "wade": "وايد",
    "soto": "سوتو",
    "walters": "والترز",
    "curtis": "كيرتس",
    "neal": "نيل",
    "caldwell": "كالدويل",
    "lowe": "لو",
    "jennings": "جينينجز",
    "barnett": "بارنيت",
    "graves": "جريفز",
    "jimenez": "خيمينيز",
    "horton": "هورتون",
    "shelton": "شيلتون",
    "barrett": "باريت",
    "obrien": "أوبراين",
    "castro": "كاسترو",
    "sutton": "ساتون",
    "gregory": "جريجوري",
    "mckinney": "ماكيني",
    "miles": "مايلز",
    "craig": "كريج",
    "rodriquez": "رودريجيز",
    "chambers": "تشامبرز",
    "holt": "هولت",
    "lambert": "لامبرت",
    "fletcher": "فليتشر",
    "watts": "واتس",
    "bates": "بيتس",
    "hale": "هيل",
    "rhodes": "رودس",
    "pena": "بينيا",
    "beck": "بيك",
    "newman": "نيومان",
    "rossi": "روسي",
    "conti": "كونتي",
    "ferrari": "فيراري",
    "esposito": "إسبوزيتو",
    "bianchi": "بيانكي",
    "romano": "رومانو",
    "colombo": "كولومبو",
    "ricci": "ريتشي",
    "marino": "مارينو",
    "greco": "جريكو",
    "gallo": "جالو",
    "de luca": "دي لوكا",
    "costa": "كوستا",
    "giordano": "جيوردانو",
    "mancini": "مانشيني",
    "rizzo": "ريزو",
    "lombardi": "لومباردي",
    "moretti": "موريتي",
    "barbieri": "باربيري",
    "fontana": "فونتانا",
    "santoro": "سانتورو",
    "mariani": "مارياني",
    "rinaldi": "رينالدي",
    "caruso": "كاروسو",
    "ferrara": "فيرارا",
    "galli": "جالي",
    "martini": "مارتيني",
    "leone": "ليوني",
    "longo": "لونجو",
    "gentile": "جنتيلي",
}


def strip_accents(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", str(text or ""))
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def normalize_key(text: str) -> str:
    return re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", strip_accents(text).lower()).strip()


def transliterate_token_to_ar(token: str) -> str:
    raw = strip_accents(token).lower()
    clean = re.sub(r"[^a-z]", "", raw)
    if not clean:
        return ""
    if clean in AR_WORD_OVERRIDES:
        return AR_WORD_OVERRIDES[clean]

    # Pre-process common multi-letter European digraphs
    s = clean
    out: list[str] = []
    i = 0
    n = len(s)
    while i < n:
        rem = s[i:]
        if rem.startswith("sch"):
            out.append("ش")
            i += 3
            continue
        if rem.startswith("tch"):
            out.append("تش")
            i += 3
            continue
        if rem.startswith("tion"):
            out.append("شن")
            i += 4
            continue
        if rem.startswith("sh") or rem.startswith("sz"):
            out.append("ش")
            i += 2
            continue
        if rem.startswith("ch") or rem.startswith("cz"):
            out.append("تش")
            i += 2
            continue
        if rem.startswith("kh"):
            out.append("خ")
            i += 2
            continue
        if rem.startswith("gh"):
            out.append("ج" if i == 0 else "غ")
            i += 2
            continue
        if rem.startswith("ph"):
            out.append("ف")
            i += 2
            continue
        if rem.startswith("th"):
            out.append("ث")
            i += 2
            continue
        if rem.startswith("ck"):
            out.append("ك")
            i += 2
            continue
        if rem.startswith("qu"):
            out.append("كو")
            i += 2
            continue
        if rem.startswith("nh") or rem.startswith("gn"):
            out.append("ني")
            i += 2
            continue
        if rem.startswith("lh"):
            out.append("لي")
            i += 2
            continue
        if rem.startswith("oo") or rem.startswith("ou"):
            out.append("و")
            i += 2
            continue
        if rem.startswith("ee") or rem.startswith("ea") or rem.startswith("ie"):
            out.append("ي")
            i += 2
            continue
        if rem.startswith("ai") or rem.startswith("ay") or rem.startswith("ei") or rem.startswith("ey"):
            out.append("اي")
            i += 2
            continue
        if rem.startswith("au") or rem.startswith("aw"):
            out.append("او")
            i += 2
            continue

        ch = s[i]
        # Collapse repeated consonants
        if i + 1 < n and s[i + 1] == ch and ch not in "aeiou":
            i += 1
        if ch == "a":
            out.append("أ" if i == 0 else "ا")
        elif ch == "e":
            if i == 0:
                out.append("إي")
            elif i == n - 1 and n > 3:
                out.append("ي" if s[i - 1] not in "aeiou" else "")
            else:
                out.append("ي")
        elif ch == "i":
            out.append("إي" if i == 0 else "ي")
        elif ch == "o":
            out.append("أو" if i == 0 else "و")
        elif ch == "u":
            out.append("أو" if i == 0 else "و")
        elif ch == "y":
            out.append("ي")
        elif ch == "b":
            out.append("ب")
        elif ch == "c":
            nxt = s[i + 1] if i + 1 < n else ""
            out.append("س" if nxt in "eiy" else "ك")
        elif ch == "d":
            out.append("د")
        elif ch == "f":
            out.append("ف")
        elif ch == "g":
            out.append("ج")
        elif ch == "h":
            out.append("ه")
        elif ch == "j":
            out.append("ج")
        elif ch == "k":
            out.append("ك")
        elif ch == "l":
            out.append("ل")
        elif ch == "m":
            out.append("م")
        elif ch == "n":
            out.append("ن")
        elif ch == "p":
            out.append("ب")
        elif ch == "q":
            out.append("ك")
        elif ch == "r":
            out.append("ر")
        elif ch == "s":
            out.append("س")
        elif ch == "t":
            out.append("ت")
        elif ch == "v":
            out.append("ف")
        elif ch == "w":
            out.append("و")
        elif ch == "x":
            out.append("كس")
        elif ch == "z":
            out.append("ز")
        i += 1
    res = "".join(out)
    # Clean awkward double long-vowels
    res = re.sub(r"يي+", "ي", res)
    res = re.sub(r"وو+", "و", res)
    res = re.sub(r"اا+", "ا", res)
    return res or "لاعب"


def transliterate_name_to_ar(name: str, native_name: str = "") -> str:
    native = str(native_name or "").strip()
    if native and AR_RE.search(native):
        # Keep only clean Arabic words if mixed
        ar_only = re.sub(r"[^\u0600-\u06ff\s\-]", "", native).strip()
        ar_only = re.sub(r"\s+", " ", ar_only)
        if len(ar_only) >= 3:
            return ar_only

    parts = re.split(r"[\s\-]+", str(name or "").strip())
    translated = [transliterate_token_to_ar(p) for p in parts if p.strip()]
    translated = [t for t in translated if t]
    return " ".join(translated) if translated else "لاعب"


def canonical_club(raw_club: str) -> str:
    cleaned = re.sub(r"\s*\(\d+\)$", "", str(raw_club or "")).strip()
    if not cleaned:
        return "World Football"
    return CLUB_CANONICAL_MAP.get(cleaned.lower(), cleaned)


def canonical_nation(raw_cit: str) -> str:
    text = str(raw_cit or "").strip()
    if not text:
        return "World"
    # Transfermarkt sometimes lists dual citizenship separated by two spaces or newline
    first = re.split(r"\s{2,}|[,/|]", text)[0].strip()
    return NATION_CANONICAL_MAP.get(first.lower(), first)


def make_slug_id(name: str, tm_id: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "_", strip_accents(name).lower()).strip("_")
    if len(base) > 22:
        base = base[:22].rstrip("_")
    return f"tm_{base}_{tm_id}" if base else f"tm_{tm_id}"


def deterministic_jitter(seed_str: str, salt: str, lo: int, hi: int) -> int:
    h = hashlib.sha256(f"{seed_str}:{salt}".encode("utf-8")).digest()
    val = int.from_bytes(h[:4], "big")
    return lo + (val % (hi - lo + 1))


def clamp_int(v: float, lo: int = 30, hi: int = 96) -> int:
    return int(round(max(float(lo), min(float(hi), v))))


def calibrate_tm_player(
    *,
    tm_id: str,
    name: str,
    native_name: str,
    club: str,
    nation: str,
    comp_id: str,
    pos_raw: str,
    market_val_eur: float,
    height_cm: float,
    birth_year: int,
    foot: str,
    ar_lookup: dict[str, str],
) -> dict[str, Any]:
    pos_key = str(pos_raw or "").strip().lower()
    pos, role = POSITION_MAP.get(pos_key, ("CM", "MID"))

    # Calibrated OVR curve from market value (EUR), competition tier, and age.
    # Capped at 86 (87 for >= €110M megastars) so curated 88..95 legends remain supreme.
    mv_m = max(0.25, market_val_eur / 1_000_000.0)
    base_ovr = 68.5 + 3.65 * math.log(mv_m + 0.65)
    comp_bonus = COMP_OVR_BONUS.get(comp_id, -0.3)

    age = max(16, min(42, 2026 - birth_year)) if birth_year >= 1975 else 25
    # Experienced veterans have lower Transfermarkt resale value than their actual on-pitch level
    age_adj = 0.0
    if age >= 33:
        age_adj = 2.6
    elif age >= 30:
        age_adj = 1.6
    elif age >= 28:
        age_adj = 0.7
    elif age <= 20:
        # Youngsters carry high resale premium in Transfermarkt relative to current polish
        age_adj = -1.4

    # Slight position market-value correction (GKs and CBs trade for less than wingers/STs)
    pos_val_adj = 1.1 if role == "GK" else (0.5 if pos == "CB" else 0.0)
    tiny_noise = deterministic_jitter(tm_id, "ovr", -1, 1) * 0.45

    max_cap = 87 if mv_m >= 110.0 else 86
    ovr = clamp_int(base_ovr + comp_bonus + age_adj + pos_val_adj + tiny_noise, 70, max_cap)

    # Height & age modifiers create genuine player archetypes (speedster vs target man vs technician)
    h = height_cm if 158.0 <= height_cm <= 208.0 else 181.0
    tall_delta = (h - 181.0) / 4.5  # positive for tall players, negative for compact agile players
    speed_age_delta = max(-7.0, min(4.0, (25.5 - age) * 0.65))
    iq_age_delta = max(-3.0, min(4.0, (age - 23.0) * 0.45))

    j = lambda salt, lo=-4, hi=4: deterministic_jitter(tm_id, salt, lo, hi)

    if role == "GK":
        pac = clamp_int(50 + speed_age_delta + j("pac", -4, 4), 40, 68)
        sho = clamp_int(35 + j("sho", -5, 5), 25, 52)
        pas = clamp_int(ovr - 9 + iq_age_delta + j("pas", -5, 6), 58, 86)
        dri = clamp_int(52 + j("dri", -5, 5), 42, 68)
        dfn = clamp_int(48 + j("def", -5, 5), 38, 62)
        phy = clamp_int(ovr - 2 + tall_delta * 1.4 + j("phy", -3, 4), 66, 88)
        gk = clamp_int(ovr + 1 + j("gk", -1, 2), 70, 89)
    elif role == "DEF":
        is_fb = pos in {"LB", "RB", "LWB", "RWB"}
        if is_fb:
            pac = clamp_int(ovr + 3 - tall_delta * 1.3 + speed_age_delta + j("pac", -4, 5), 68, 93)
            sho = clamp_int(ovr - 14 + j("sho", -6, 6), 46, 79)
            pas = clamp_int(ovr - 2 + iq_age_delta + j("pas", -4, 5), 64, 86)
            dri = clamp_int(ovr - 2 - tall_delta * 1.1 + j("dri", -4, 5), 64, 86)
            dfn = clamp_int(ovr - 1 + j("def", -4, 4), 67, 87)
            phy = clamp_int(ovr - 2 + tall_delta * 1.5 + j("phy", -4, 5), 64, 87)
        else:
            pac = clamp_int(ovr - 5 - tall_delta * 1.2 + speed_age_delta + j("pac", -5, 5), 58, 86)
            sho = clamp_int(ovr - 26 + j("sho", -6, 6), 36, 70)
            pas = clamp_int(ovr - 7 + iq_age_delta + j("pas", -5, 6), 58, 85)
            dri = clamp_int(ovr - 12 - tall_delta * 0.9 + j("dri", -5, 5), 54, 81)
            dfn = clamp_int(ovr + 2 + j("def", -2, 3), 70, 89)
            phy = clamp_int(ovr + 2 + tall_delta * 1.6 + j("phy", -3, 4), 70, 91)
        gk = 18
    elif role == "MID":
        if pos == "CDM":
            pac = clamp_int(ovr - 4 - tall_delta * 0.9 + speed_age_delta + j("pac", -4, 4), 62, 85)
            sho = clamp_int(ovr - 10 + j("sho", -6, 6), 55, 82)
            pas = clamp_int(ovr + 1 + iq_age_delta + j("pas", -3, 4), 68, 89)
            dri = clamp_int(ovr - 4 - tall_delta * 0.8 + j("dri", -4, 4), 64, 85)
            dfn = clamp_int(ovr + 1 + j("def", -3, 4), 68, 88)
            phy = clamp_int(ovr + 2 + tall_delta * 1.4 + j("phy", -3, 4), 68, 90)
        elif pos == "CAM":
            pac = clamp_int(ovr - 1 - tall_delta * 1.1 + speed_age_delta + j("pac", -5, 5), 66, 90)
            sho = clamp_int(ovr - 1 + j("sho", -4, 5), 66, 88)
            pas = clamp_int(ovr + 2 + iq_age_delta + j("pas", -3, 4), 70, 90)
            dri = clamp_int(ovr + 3 - tall_delta * 1.0 + j("dri", -3, 4), 71, 91)
            dfn = clamp_int(ovr - 22 + j("def", -6, 6), 40, 72)
            phy = clamp_int(ovr - 8 + tall_delta * 1.5 + j("phy", -4, 5), 56, 82)
        elif pos in {"LM", "RM"}:
            pac = clamp_int(ovr + 4 - tall_delta * 1.1 + speed_age_delta + j("pac", -4, 5), 72, 93)
            sho = clamp_int(ovr - 4 + j("sho", -5, 5), 62, 85)
            pas = clamp_int(ovr - 1 + iq_age_delta + j("pas", -4, 4), 66, 87)
            dri = clamp_int(ovr + 2 - tall_delta * 0.9 + j("dri", -3, 4), 70, 90)
            dfn = clamp_int(ovr - 16 + j("def", -6, 6), 45, 76)
            phy = clamp_int(ovr - 5 + tall_delta * 1.3 + j("phy", -4, 4), 60, 84)
        else:  # CM
            pac = clamp_int(ovr - 2 - tall_delta * 0.8 + speed_age_delta + j("pac", -5, 5), 64, 88)
            sho = clamp_int(ovr - 5 + j("sho", -5, 6), 60, 85)
            pas = clamp_int(ovr + 2 + iq_age_delta + j("pas", -3, 4), 70, 90)
            dri = clamp_int(ovr + 1 - tall_delta * 0.8 + j("dri", -4, 4), 68, 89)
            dfn = clamp_int(ovr - 6 + j("def", -6, 6), 58, 84)
            phy = clamp_int(ovr - 1 + tall_delta * 1.4 + j("phy", -4, 5), 64, 88)
        gk = 18
    else:  # FWD
        is_winger = pos in {"LW", "RW"}
        if is_winger:
            pac = clamp_int(ovr + 5 - tall_delta * 1.2 + speed_age_delta + j("pac", -4, 5), 74, 94)
            sho = clamp_int(ovr - 1 + j("sho", -4, 5), 66, 88)
            pas = clamp_int(ovr - 3 + iq_age_delta + j("pas", -4, 5), 64, 86)
            dri = clamp_int(ovr + 4 - tall_delta * 1.0 + j("dri", -3, 4), 72, 92)
            dfn = clamp_int(42 + j("def", -6, 8), 32, 60)
            phy = clamp_int(ovr - 7 + tall_delta * 1.5 + j("phy", -4, 5), 56, 82)
        else:  # ST / CF
            pac = clamp_int(ovr + 1 - tall_delta * 1.3 + speed_age_delta + j("pac", -5, 5), 66, 93)
            sho = clamp_int(ovr + 2 + j("sho", -3, 4), 70, 90)
            pas = clamp_int(ovr - 8 + iq_age_delta + j("pas", -5, 5), 58, 84)
            dri = clamp_int(ovr - 1 - tall_delta * 1.1 + j("dri", -4, 5), 65, 89)
            dfn = clamp_int(38 + j("def", -6, 6), 30, 56)
            phy = clamp_int(ovr + 1 + tall_delta * 1.8 + j("phy", -4, 5), 64, 92)
        gk = 18

    norm_n = normalize_key(name)
    name_ar = ar_lookup.get(norm_n) or transliterate_name_to_ar(name, native_name)
    scope = COMP_SCOPE_LABEL.get(comp_id, "2026/27 Modern")

    aliases: list[str] = []
    ascii_name = strip_accents(name)
    if ascii_name != name:
        aliases.append(ascii_name)
    parts = ascii_name.split()
    if len(parts) >= 2 and len(parts[-1]) >= 4:
        aliases.append(parts[-1])

    return {
        "id": make_slug_id(name, tm_id),
        "name": name,
        "nameAr": name_ar,
        "aliases": aliases,
        "club": club,
        "nation": nation,
        "era": "modern",
        "scope": scope,
        "pos": pos,
        "role": role,
        "ovr": ovr,
        "pac": pac,
        "sho": sho,
        "pas": pas,
        "dri": dri,
        "def": dfn,
        "phy": phy,
        "gk": gk,
    }


def ingest(tm_dir: Path, out_path: Path = DEFAULT_OUT_PATH) -> list[dict[str, Any]]:
    # 1. Load latest club competition mapping
    club_comp: dict[str, str] = {}
    club_season: dict[str, int] = {}
    with (tm_dir / "team_details.csv").open("r", encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            cid = str(row.get("club_id") or "").strip()
            if not cid:
                continue
            season = int(row["season_id"]) if str(row.get("season_id") or "").isdigit() else 0
            if cid not in club_season or season >= club_season[cid]:
                club_season[cid] = season
                club_comp[cid] = str(row.get("competition_id") or "").strip()

    # 2. Load active latest market values (>= 2023-06-01)
    market_values: dict[str, float] = {}
    with (tm_dir / "player_latest_market_value.csv").open("r", encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            if str(row.get("date_unix") or "") < "2023-06-01":
                continue
            try:
                val = float(row.get("value") or 0.0)
            except ValueError:
                continue
            if val > 0:
                market_values[str(row["player_id"]).strip()] = val

    # 3. Optional curated Arabic name map
    ar_lookup: dict[str, str] = {}
    if DEFAULT_AR_NAMES_PATH.exists():
        raw_ar: dict[str, str] = json.loads(DEFAULT_AR_NAMES_PATH.read_text(encoding="utf-8"))
        for k, v in raw_ar.items():
            nk = normalize_key(k)
            if nk and str(v or "").strip():
                ar_lookup[nk] = str(v).strip()

    # 4. Filter and calibrate active players
    candidates: list[tuple[float, dict[str, Any]]] = []
    seen_norm_names: set[str] = set()

    with (tm_dir / "player_profiles.csv").open("r", encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            tm_id = str(row.get("player_id") or "").strip()
            mv = market_values.get(tm_id, 0.0)
            if mv <= 0:
                continue

            if str(row.get("date_of_death") or "").strip():
                continue

            raw_club = re.sub(r"\s*\(\d+\)$", "", str(row.get("current_club_name") or "")).strip()
            if not raw_club or not raw_club.strip("- ") or raw_club.lower() in {"retired", "without club", "unknown", "career break"}:
                continue
            if re.search(r"\b(u19|u21|u23|ii|b team|castilla|atlètic|atletic|juvenil|youth)\b", raw_club, re.I):
                continue

            raw_name = re.sub(r"\s*\(\d+\)$", "", str(row.get("player_name") or "")).strip()
            if not raw_name or len(raw_name) < 3:
                continue

            cid = str(row.get("current_club_id") or "").strip()
            comp_id = club_comp.get(cid, "")
            nation = canonical_nation(row.get("citizenship") or "")
            club = canonical_club(raw_club)

            include = False
            if comp_id in TOP5_COMPS and mv >= 3_000_000:
                include = True
            elif comp_id in SECONDARY_COMPS and mv >= 5_500_000:
                include = True
            elif mv >= 6_000_000:
                include = True
            elif nation == "Egypt" and mv >= 250_000:
                include = True
            elif nation in ARAB_PRIORITY_NATIONS and mv >= 2_500_000:
                include = True

            if not include:
                continue

            norm_name = normalize_key(raw_name)
            if not norm_name or norm_name in seen_norm_names:
                continue
            seen_norm_names.add(norm_name)

            dob = str(row.get("date_of_birth") or "")
            birth_year = int(dob[:4]) if len(dob) >= 4 and dob[:4].isdigit() else 2001
            try:
                height_cm = float(row.get("height") or 0.0)
            except ValueError:
                height_cm = 0.0

            rec = calibrate_tm_player(
                tm_id=tm_id,
                name=raw_name,
                native_name=str(row.get("name_in_home_country") or ""),
                club=club,
                nation=nation,
                comp_id=comp_id,
                pos_raw=str(row.get("position") or row.get("main_position") or ""),
                market_val_eur=mv,
                height_cm=height_cm,
                birth_year=birth_year,
                foot=str(row.get("foot") or ""),
                ar_lookup=ar_lookup,
            )
            candidates.append((mv, rec))

    # Sort by market value descending, then name, and keep a clean comprehensive set (up to 2,100)
    candidates.sort(key=lambda item: (-item[0], item[1]["name"]))
    selected = [rec for _, rec in candidates[:2100]]
    selected.sort(key=lambda x: (-x["ovr"], x["name"], x["id"]))

    out_path.write_text(json.dumps(selected, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return selected


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: ingest_transfermarkt.py <tm_data_dir>")
    tm_dir = Path(sys.argv[1])
    rows = ingest(tm_dir)
    print(f"Wrote {len(rows)} Transfermarkt players to {DEFAULT_OUT_PATH}")


if __name__ == "__main__":
    main()
