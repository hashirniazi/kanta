data "aws_caller_identity" "current" {}

resource "aws_s3_bucket" "vault" {
  bucket = "${var.project_name}-vault-${var.environment}-${data.aws_caller_identity.current.account_id}"

  tags = {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_s3_bucket_public_access_block" "vault" {
  bucket = aws_s3_bucket.vault.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "vault" {
  bucket = aws_s3_bucket.vault.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_dynamodb_table" "settings" {
  name         = "${var.project_name}-settings"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "kanta_id"

  attribute {
    name = "kanta_id"
    type = "S"
  }

  tags = {
    Project     = var.project_name
    Environment = var.environment
  }
}

resource "aws_dynamodb_table" "parties" {
  name         = "${var.project_name}-parties"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "kanta_id"
  range_key    = "party_id"

  attribute {
    name = "kanta_id"
    type = "S"
  }

  attribute {
    name = "party_id"
    type = "S"
  }

  tags = {
    Project     = var.project_name
    Environment = var.environment
  }
}

resource "aws_dynamodb_table" "vehicles" {
  name         = "${var.project_name}-vehicles"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "kanta_id"
  range_key    = "plate_key"

  attribute {
    name = "kanta_id"
    type = "S"
  }

  attribute {
    name = "plate_key"
    type = "S"
  }

  tags = {
    Project     = var.project_name
    Environment = var.environment
  }
}

resource "aws_dynamodb_table" "weigh_events" {
  name         = "${var.project_name}-weigh-events"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "kanta_id"
  range_key    = "ticket_id"

  attribute {
    name = "kanta_id"
    type = "S"
  }

  attribute {
    name = "ticket_id"
    type = "S"
  }

  global_secondary_index {
    name            = "ticket_id-index"
    hash_key        = "ticket_id"
    projection_type = "ALL"
  }

  tags = {
    Project     = var.project_name
    Environment = var.environment
  }
}

resource "aws_dynamodb_table" "audit_log" {
  name         = "${var.project_name}-audit-log"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "kanta_id"
  range_key    = "log_id"

  attribute {
    name = "kanta_id"
    type = "S"
  }

  attribute {
    name = "log_id"
    type = "S"
  }

  tags = {
    Project     = var.project_name
    Environment = var.environment
  }
}

resource "aws_sns_topic" "alerts" {
  name = "${var.project_name}-alerts"

  tags = {
    Project     = var.project_name
    Environment = var.environment
  }
}

resource "aws_sns_topic_subscription" "email" {
  count     = var.alert_email != "" ? 1 : 0
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}
