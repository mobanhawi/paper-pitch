output "access_application_id" {
  description = "Cloudflare Access Application UUID."
  value       = cloudflare_zero_trust_access_application.paper_pitch.id
}

output "access_application_aud" {
  description = "Application Audience (AUD) tag — copy into wrangler.jsonc vars.ACCESS_AUD for Worker JWT verification."
  value       = cloudflare_zero_trust_access_application.paper_pitch.aud
}

output "access_team_domain" {
  description = "Team domain URL — copy into wrangler.jsonc vars.ACCESS_TEAM_DOMAIN."
  value       = "https://${var.zero_trust_team_name}.cloudflareaccess.com"
}

output "wrangler_vars_snippet" {
  description = "Ready-to-paste vars block for wrangler.jsonc."
  value = jsonencode({
    ACCESS_TEAM_DOMAIN = "https://${var.zero_trust_team_name}.cloudflareaccess.com"
    ACCESS_AUD         = cloudflare_zero_trust_access_application.paper_pitch.aud
  })
}
