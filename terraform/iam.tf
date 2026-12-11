data "aws_iam_policy_document" "ec2_assume" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "kanta_ec2" {
  name               = "${var.project_name}-ec2-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json

  tags = {
    Project     = var.project_name
    Environment = var.environment
  }
}

data "aws_iam_policy_document" "kanta_app_policy" {
  statement {
    sid    = "S3VaultScopedAccess"
    effect = "Allow"
    actions = [
      "s3:PutObject",
      "s3:GetObject",
      "s3:ListBucket",
    ]
    resources = [
      aws_s3_bucket.vault.arn,
      "${aws_s3_bucket.vault.arn}/*",
    ]
  }

  statement {
    sid    = "DynamoDBKantaTablesAccess"
    effect = "Allow"
    actions = [
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
      "dynamodb:Query",
      "dynamodb:Scan",
    ]
    resources = [
      aws_dynamodb_table.settings.arn,
      "${aws_dynamodb_table.settings.arn}/index/*",
      aws_dynamodb_table.parties.arn,
      "${aws_dynamodb_table.parties.arn}/index/*",
      aws_dynamodb_table.vehicles.arn,
      "${aws_dynamodb_table.vehicles.arn}/index/*",
      aws_dynamodb_table.weigh_events.arn,
      "${aws_dynamodb_table.weigh_events.arn}/index/*",
      aws_dynamodb_table.audit_log.arn,
      "${aws_dynamodb_table.audit_log.arn}/index/*",
    ]
  }

  statement {
    sid       = "RekognitionPlateOCR"
    effect    = "Allow"
    actions   = ["rekognition:DetectText"]
    resources = ["*"]
  }

  statement {
    sid       = "SNSPublishAlerts"
    effect    = "Allow"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alerts.arn]
  }
}

resource "aws_iam_role_policy" "kanta_app_policy" {
  name   = "${var.project_name}-app-policy"
  role   = aws_iam_role.kanta_ec2.id
  policy = data.aws_iam_policy_document.kanta_app_policy.json
}

resource "aws_iam_instance_profile" "kanta_ec2_profile" {
  name = "${var.project_name}-ec2-profile"
  role = aws_iam_role.kanta_ec2.name
}
