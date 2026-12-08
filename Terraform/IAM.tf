# Get current AWS account information
data "aws_caller_identity" "current" {}

data "aws_region" "current" {}

# IAM Role for Jenkins EC2
resource "aws_iam_role" "jenkins_role" {
  name = "Jenkins-EC2-Role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [{
      Effect = "Allow"

      Principal = {
        Service = "ec2.amazonaws.com"
      }

      Action = "sts:AssumeRole"
    }]
  })

  tags = {
    Name        = "Jenkins-EC2-Role"
    Environment = "Production"
  }
}

# IAM Policy for ECR Push
resource "aws_iam_role_policy" "jenkins_ecr_policy" {
  name = "Jenkins-ECR-Push-Policy"
  role = aws_iam_role.jenkins_role.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Effect = "Allow"

        Action = [
          "ecr:GetAuthorizationToken"
        ]

        Resource = "*"
      },
      {
        Effect = "Allow"

        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:InitiateLayerUpload",
          "ecr:UploadLayerPart",
          "ecr:CompleteLayerUpload",
          "ecr:PutImage"
        ]

        Resource = "arn:aws:ecr:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:repository/*"
      }
    ]
  })
}

# Instance Profile
resource "aws_iam_instance_profile" "jenkins_profile" {
  name = "Jenkins-EC2-Profile"

  role = aws_iam_role.jenkins_role.name
}
# =====================================
# Worker IAM Role
# =====================================

resource "aws_iam_role" "worker_role" {
  name = "K8s-Worker-EC2-Role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [{
      Effect = "Allow"

      Principal = {
        Service = "ec2.amazonaws.com"
      }

      Action = "sts:AssumeRole"
    }]
  })

  tags = {
    Name        = "K8s-Worker-EC2-Role"
    Environment = "Production"
  }
}
# =====================================
# Worker ECR Pull Policy
# =====================================

resource "aws_iam_role_policy" "worker_ecr_policy" {
  name = "Worker-ECR-Pull-Policy"
  role = aws_iam_role.worker_role.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Effect = "Allow"

        Action = [
          "ecr:GetAuthorizationToken"
        ]

        Resource = "*"
      },
      {
        Effect = "Allow"

        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:GetDownloadUrlForLayer",
          "ecr:BatchGetImage"
        ]

        Resource = [
          aws_ecr_repository.frontend.arn,
          aws_ecr_repository.backend.arn
        ]
      }
    ]
  })
}
# =====================================
# Worker Instance Profile
# =====================================

resource "aws_iam_instance_profile" "worker_profile" {
  name = "K8s-Worker-EC2-Profile"

  role = aws_iam_role.worker_role.name
}