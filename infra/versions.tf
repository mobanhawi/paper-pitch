terraform {
  required_version = ">= 1.6.0"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }
}

# Authentication: export CLOUDFLARE_API_TOKEN="<token>" before running terraform.
# Required Cloudflare API Token permissions:
#   - Account / Access: Apps and Policies (Edit)
provider "cloudflare" {}
