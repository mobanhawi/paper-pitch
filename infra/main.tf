locals {
  all_domains = distinct(concat([var.app_domain], var.extra_domains))

  attached_policies = concat(
    length(var.bypass_ip_cidrs) > 0 ? [
      {
        id         = cloudflare_zero_trust_access_policy.bypass_home_ips[0].id
        precedence = 1
      }
    ] : [],
    [
      {
        id         = cloudflare_zero_trust_access_policy.allow_family_emails.id
        precedence = length(var.bypass_ip_cidrs) > 0 ? 2 : 1
      }
    ]
  )
}

# Account-level reusable Access policy: Allow listed family emails via One-Time PIN.
resource "cloudflare_zero_trust_access_policy" "allow_family_emails" {
  account_id       = var.cloudflare_account_id
  name             = "${var.app_name} - Allow Family Emails"
  decision         = "allow"
  session_duration = var.session_duration

  include = [
    for addr in var.allowed_emails : {
      email = {
        email = addr
      }
    }
  ]

  lifecycle {
    create_before_destroy = true
  }
}

# Optional Access policy: Bypass login from trusted home IP ranges.
resource "cloudflare_zero_trust_access_policy" "bypass_home_ips" {
  count      = length(var.bypass_ip_cidrs) > 0 ? 1 : 0
  account_id = var.cloudflare_account_id
  name       = "${var.app_name} - Bypass Home IPs"
  decision   = "bypass"

  include = [
    for cidr in var.bypass_ip_cidrs : {
      ip = {
        ip = cidr
      }
    }
  ]

  lifecycle {
    create_before_destroy = true
  }
}

# Self-hosted Cloudflare Access Application protecting the Worker URL(s).
resource "cloudflare_zero_trust_access_application" "paper_pitch" {
  account_id                 = var.cloudflare_account_id
  name                       = var.app_name
  type                       = "self_hosted"
  domain                     = var.app_domain
  self_hosted_domains        = local.all_domains
  session_duration           = var.session_duration
  auto_redirect_to_identity  = false
  app_launcher_visible       = true
  http_only_cookie_attribute = true
  same_site_cookie_attribute = "lax"

  policies = local.attached_policies
}
