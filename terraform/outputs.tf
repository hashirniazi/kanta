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

output "ec2_public_dns" {
  value = try(aws_instance.app[0].public_dns, null)
}

output "cloudfront_domain" {
  value = try(aws_cloudfront_distribution.kanta[0].domain_name, null)
}

output "app_url" {
  value = try("https://${aws_cloudfront_distribution.kanta[0].domain_name}", null)
}
