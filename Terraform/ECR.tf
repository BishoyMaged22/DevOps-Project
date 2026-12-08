# Frontend ECR Repository
resource "aws_ecr_repository" "frontend" {
  name                 = "star-cinema-frontend"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = {
    Name        = "Star-Cinema-Frontend"
    Environment = "Production"
  }
}

# Backend ECR Repository
resource "aws_ecr_repository" "backend" {
  name                 = "star-cinema-backend"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = {
    Name        = "Star-Cinema-Backend"
    Environment = "Production"
  }
}
