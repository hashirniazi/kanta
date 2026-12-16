variable "region" {
  description = "AWS region for all Kanta resources."
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Project prefix for naming AWS resources."
  type        = string
  default     = "kanta"
}

variable "environment" {
  description = "Environment suffix (e.g., prod, dev)."
  type        = string
  default     = "prod"
}

variable "alert_email" {
  description = "Optional email subscribed to SNS for Red-flag night alerts."
  type        = string
  default     = ""
}

variable "enable_ec2_hosting" {
  description = "Set true to provision EC2 + CloudFront HTTPS hosting."
  type        = bool
  default     = false
}

variable "my_ip_cidr" {
  description = "Your public IPv4 CIDR for SSH access when EC2 hosting is enabled."
  type        = string
  default     = ""
}

variable "instance_type" {
  description = "EC2 instance type for Kanta web/API host."
  type        = string
  default     = "t3.micro"
}

variable "ssh_cidrs" {
  description = "List of operator public IPv4 CIDRs allowed for SSH."
  type        = list(string)
  default     = []
}
variable "enable_ha_alb" {
  description = "When enable_ec2_hosting is true, deploy Multi-AZ ALB + 2 EC2 instances across us-east-1a/1b with SG layering and CloudWatch health alarm."
  type        = bool
  default     = true
}
