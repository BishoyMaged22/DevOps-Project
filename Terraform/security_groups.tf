# =====================================
# Cluster Security Group (master <-> worker)
# =====================================
resource "aws_security_group" "cluster_sg" {
  name        = "k8s-cluster-sg"
  description = "Traffic between master and worker"
  vpc_id      = aws_vpc.production_vpc.id

  ingress {
    description = "All traffic between cluster nodes"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    self        = true
  }

  tags = { Name = "k8s-cluster-sg" }
}

# =====================================
# Master Security Group
# =====================================
resource "aws_security_group" "master_sg" {
  name        = "master-sg"
  description = "Kubernetes Master Security Group"
  vpc_id      = aws_vpc.production_vpc.id

  ingress {
    description = "SSH from my IP"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.my_ip]
  }

  ingress {
    description = "Kubernetes API from my IP"
    from_port   = 6443
    to_port     = 6443
    protocol    = "tcp"
    cidr_blocks = [var.my_ip]
  }

  ingress {
    description     = "Kubernetes API from Jenkins"
    from_port       = 6443
    to_port         = 6443
    protocol        = "tcp"
    security_groups = [aws_security_group.jenkins_sg.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "master-sg" }
}

# =====================================
# Worker Security Group
# =====================================
resource "aws_security_group" "worker_sg" {
  name        = "worker-sg"
  description = "Kubernetes Worker Security Group"
  vpc_id      = aws_vpc.production_vpc.id

  ingress {
    description = "SSH from my IP"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.my_ip]
  }

  ingress {
    description = "Application NodePort"
    from_port   = 30080
    to_port     = 30080
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "worker-sg" }
}

# =====================================
# Jenkins Security Group
# =====================================
resource "aws_security_group" "jenkins_sg" {
  name        = "jenkins-sg"
  description = "Jenkins Server Security Group"
  vpc_id      = aws_vpc.production_vpc.id

  ingress {
    description = "SSH from my IP"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.my_ip]
  }

  ingress {
    description = "Jenkins UI from my IP"
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = [var.my_ip]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "jenkins-sg"
  }
}

# =====================================
# RDS MySQL Security Group
# =====================================
resource "aws_security_group" "rds_sg" {
  name        = "rds-mysql-sg"
  description = "Allow MySQL access from Kubernetes Worker only"
  vpc_id      = aws_vpc.production_vpc.id

  ingress {
    description     = "MySQL from Kubernetes Worker"
    from_port       = 3306
    to_port         = 3306
    protocol        = "tcp"
    security_groups = [aws_security_group.worker_sg.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "RDS-MySQL-SG"
    Environment = "Production"
  }
}

