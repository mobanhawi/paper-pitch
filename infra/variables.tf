variable "cloudflare_account_id" {
  description = "Your Cloudflare Account ID (visible in Cloudflare Dashboard URL or Workers Overview)."
  type        = string
}

variable "zero_trust_team_name" {
  description = "Your Cloudflare Zero Trust team name (the subdomain of <team>.cloudflareaccess.com)."
  type        = string
}

variable "app_name" {
  description = "Display name of the Cloudflare Access application."
  type        = string
  default     = "Paper Pitch Soccer Simulator"
}

variable "app_domain" {
  description = "Primary hostname of the deployed Worker (e.g. paper-pitch.<subdomain>.workers.dev or soccer.example.com)."
  type        = string
}

variable "extra_domains" {
  description = "Optional extra hostnames to protect under the same Access app (e.g. preview wildcard *-paper-pitch.<subdomain>.workers.dev)."
  type        = list(string)
  default     = []
}

variable "allowed_emails" {
  description = "List of family email addresses allowed to sign in via Cloudflare Access One-Time PIN."
  type        = list(string)

  validation {
    condition     = length(var.allowed_emails) > 0
    error_message = "Specify at least one allowed email address in allowed_emails."
  }
}

variable "bypass_ip_cidrs" {
  description = "Optional list of home IP CIDRs (e.g. [\"203.0.113.10/32\"]) that bypass login prompts."
  type        = list(string)
  default     = []
}

variable "session_duration" {
  description = "Cloudflare Access session length (e.g. 720h = 30 days so family devices stay signed in)."
  type        = string
  default     = "720h"
}
