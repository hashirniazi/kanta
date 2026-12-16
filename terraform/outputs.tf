output "aws_region" {
  value = var.region
}

output "s3_bucket" {
  value = aws_s3_bucket.vault.bucket
}

output "dynamodb_prefix" {
  value = var.project_name
}

output "sns_topic_arn" {
  value = aws_sns_topic.alerts.arn
}

output "iam_role_arn" {
  value = aws_iam_role.kanta_ec2.arn
}

output "ec2_public_ip" {
  value = try(aws_instance.app[0].public_ip, null)
}

output "ec2_public_ips" {
  value = [for inst in aws_instance.app : inst.public_ip]
}

output "ec2_instance_ids" {
  value = [for inst in aws_instance.app : inst.id]
}

output "ec2_availability_zones" {
  value = { for inst in aws_instance.app : inst.id => inst.availability_zone }
}

output "ec2_public_dns" {
  value = try(aws_instance.app[0].public_dns, null)
}

output "alb_dns_name" {
  value = try(aws_lb.kanta[0].dns_name, null)
}

output "alb_url" {
  value = try("http://${aws_lb.kanta[0].dns_name}", null)
}

output "target_group_arn" {
  value = try(aws_lb_target_group.kanta[0].arn, null)
}

output "cloudfront_domain" {
  value = try(aws_cloudfront_distribution.kanta[0].domain_name, null)
}

output "app_url" {
  value = try("https://${aws_cloudfront_distribution.kanta[0].domain_name}", null)
}
