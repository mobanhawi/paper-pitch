terraform {
  required_version = ">= 1.6.0"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }

  # Optional: uncomment to store Terraform state remotely on HCP Terraform (Free tier: $0, 500 resources)
  # so GitHub Actions remembers state across runs. Set TF_API_TOKEN as a GitHub Secret.
  # cloud {
  #   organization = "your-hcp-org"
  #   workspaces {
  #     name = "paper-pitch"
  #   }
  # }
}

# Authentication: export CLOUDFLARE_API_TOKEN="<token>" before running terraform.
# Required Cloudflare API Token permissions:
#   - Account / Workers Scripts (Edit)           [for GitHub Actions Worker deploy]
#   - Account / Access: Apps and Policies (Edit) [for Cloudflare Access Terraform]
provider "cloudflare" {}
