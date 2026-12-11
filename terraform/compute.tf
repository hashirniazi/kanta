data "aws_vpc" "default" {
  count   = var.enable_ec2_hosting ? 1 : 0
  default = true
}

data "aws_subnets" "supported" {
  count = var.enable_ec2_hosting ? 1 : 0

  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default[0].id]
  }

  filter {
    name   = "availability-zone"
    values = ["us-east-1a", "us-east-1b"]
  }
}

data "aws_ami" "ubuntu" {
  count       = var.enable_ec2_hosting ? 1 : 0
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server-*"]
  }

  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
}

data "aws_ec2_managed_prefix_list" "cloudfront" {
  count = var.enable_ec2_hosting ? 1 : 0
  name  = "com.amazonaws.global.cloudfront.origin-facing"
}

data "aws_cloudfront_cache_policy" "caching_disabled" {
  count = var.enable_ec2_hosting ? 1 : 0
  name  = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_viewer" {
  count = var.enable_ec2_hosting ? 1 : 0
  name  = "Managed-AllViewer"
}

resource "tls_private_key" "ssh" {
  count     = var.enable_ec2_hosting ? 1 : 0
  algorithm = "RSA"
  rsa_bits  = 4096
}

resource "aws_key_pair" "kanta" {
  count      = var.enable_ec2_hosting ? 1 : 0
  key_name   = "${var.project_name}-key"
  public_key = tls_private_key.ssh[0].public_key_openssh
}

resource "local_file" "private_key" {
  count           = var.enable_ec2_hosting ? 1 : 0
  content         = tls_private_key.ssh[0].private_key_pem
  filename        = "${path.module}/kanta-key.pem"
  file_permission = "0400"
}

resource "aws_security_group" "kanta_app" {
  count       = var.enable_ec2_hosting ? 1 : 0
  name        = "${var.project_name}-app-sg"
  description = "Allow CloudFront HTTP origin traffic and restricted SSH for Kanta."
  vpc_id      = data.aws_vpc.default[0].id

  tags = {
    Name        = "${var.project_name}-app-sg"
    Project     = var.project_name
    Environment = var.environment
  }
}

resource "aws_security_group_rule" "cloudfront_http_in" {
  count             = var.enable_ec2_hosting ? 1 : 0
  type              = "ingress"
  from_port         = 80
  to_port           = 80
  protocol          = "tcp"
  prefix_list_ids   = [data.aws_ec2_managed_prefix_list.cloudfront[0].id]
  security_group_id = aws_security_group.kanta_app[0].id
  description       = "Allow HTTP strictly from CloudFront origin-facing IPs"
}

locals {
  effective_ssh_cidrs = distinct(compact(concat(var.ssh_cidrs, var.my_ip_cidr != "" ? [var.my_ip_cidr] : [])))
}

resource "aws_security_group_rule" "ssh_in" {
  count             = var.enable_ec2_hosting && length(local.effective_ssh_cidrs) > 0 ? 1 : 0
  type              = "ingress"
  from_port         = 22
  to_port           = 22
  protocol          = "tcp"
  cidr_blocks       = local.effective_ssh_cidrs
  security_group_id = aws_security_group.kanta_app[0].id
  description       = "SSH from operator IP(s)"
}

resource "aws_security_group_rule" "all_out" {
  count             = var.enable_ec2_hosting ? 1 : 0
  type              = "egress"
  from_port         = 0
  to_port           = 0
  protocol          = "-1"
  cidr_blocks       = ["0.0.0.0/0"]
  security_group_id = aws_security_group.kanta_app[0].id
  description       = "Allow outbound AWS API and OS updates"
}

resource "aws_instance" "app" {
  count                       = var.enable_ec2_hosting ? 1 : 0
  ami                         = data.aws_ami.ubuntu[0].id
  instance_type               = var.instance_type
  subnet_id                   = sort(data.aws_subnets.supported[0].ids)[0]
  vpc_security_group_ids      = [aws_security_group.kanta_app[0].id]
  key_name                    = aws_key_pair.kanta[0].key_name
  iam_instance_profile        = aws_iam_instance_profile.kanta_ec2_profile.name
  associate_public_ip_address = true

  user_data = <<-USERDATA
    #!/bin/bash
    set -euxo pipefail
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -y
    apt-get install -y python3-venv python3-pip
    mkdir -p /opt/kanta/backend /opt/kanta/frontend/dist
    chown -R ubuntu:ubuntu /opt/kanta

    cat > /opt/kanta/backend/.env << ENVEOF
    AWS_REGION=${var.region}
    S3_BUCKET=${aws_s3_bucket.vault.bucket}
    DDB_PREFIX=${var.project_name}
    SNS_TOPIC_ARN=${aws_sns_topic.alerts.arn}
    PUBLIC_BASE_URL=
    ENVEOF
    chown ubuntu:ubuntu /opt/kanta/backend/.env

    cat > /etc/systemd/system/kanta.service << UNITEOF
    [Unit]
    Description=Kanta Weighbridge FastAPI + React Console
    After=network-online.target
    Wants=network-online.target

    [Service]
    Type=simple
    User=ubuntu
    WorkingDirectory=/opt/kanta/backend
    EnvironmentFile=/opt/kanta/backend/.env
    Environment=PYTHONUNBUFFERED=1
    AmbientCapabilities=CAP_NET_BIND_SERVICE
    CapabilityBoundingSet=CAP_NET_BIND_SERVICE
    ExecStart=/opt/kanta/backend/.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 80 --no-access-log
    Restart=on-failure
    RestartSec=3
    StandardOutput=journal
    StandardError=journal

    [Install]
    WantedBy=multi-user.target
    UNITEOF

    systemctl daemon-reload
    systemctl enable kanta.service
  USERDATA

  tags = {
    Name        = "${var.project_name}-app"
    Project     = var.project_name
    Environment = var.environment
  }
}

resource "aws_cloudfront_distribution" "kanta" {
  count           = var.enable_ec2_hosting ? 1 : 0
  enabled         = true
  is_ipv6_enabled = true
  comment         = "HTTPS termination for Kanta webcam and bay display"
  price_class     = "PriceClass_100"

  origin {
    domain_name = aws_instance.app[0].public_dns
    origin_id   = "kanta-ec2-origin"

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "http-only"
      origin_ssl_protocols   = ["TLSv1.2"]
      origin_read_timeout    = 60
    }
  }

  default_cache_behavior {
    target_origin_id         = "kanta-ec2-origin"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.caching_disabled[0].id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer[0].id
    compress                 = true
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = {
    Project     = var.project_name
    Environment = var.environment
  }
}
