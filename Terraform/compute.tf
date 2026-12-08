
resource "aws_key_pair" "production_key" {
  key_name   = "production-key"
  public_key = file("C:/Users/LEGION/.ssh/production-key.pub")

  tags = {
    Name = "Production-Key"
  }
}
# Kubernetes Master EC2
resource "aws_instance" "k8s_master" {
  ami                         = var.ubuntu_ami_id
  instance_type               = "m7i-flex.large"
  subnet_id                   = aws_subnet.public_subnet.id
  vpc_security_group_ids      = [aws_security_group.master_sg.id, aws_security_group.cluster_sg.id]
  key_name                    = aws_key_pair.production_key.key_name
  associate_public_ip_address = true

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 8
    encrypted             = false
    delete_on_termination = true

    tags = {
      Name = "Production-K8s-Master-Volume"
    }
  }

  tags = {
    Name        = "Production-K8s-Master"
    Environment = "Production"
    Role        = "Kubernetes-Master"
  }
}

# Kubernetes Worker EC2
resource "aws_instance" "k8s_worker" {
  ami                         = var.ubuntu_ami_id
  instance_type               = "m7i-flex.large"
  subnet_id                   = aws_subnet.public_subnet.id
  key_name                    = aws_key_pair.production_key.key_name
  associate_public_ip_address = true
  vpc_security_group_ids      = [aws_security_group.worker_sg.id, aws_security_group.cluster_sg.id]

  iam_instance_profile = aws_iam_instance_profile.worker_profile.name

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 8
    encrypted             = false
    delete_on_termination = true

    tags = {
      Name = "Production-K8s-Worker-Volume"
    }
  }

  tags = {
    Name        = "Production-K8s-Worker"
    Environment = "Production"
    Role        = "Kubernetes-Worker"
  }
}

# Jenkins Server EC2
resource "aws_instance" "jenkins_server" {
  ami                         = var.ubuntu_ami_id
  instance_type               = "m7i-flex.large"
  subnet_id                   = aws_subnet.public_subnet.id
  vpc_security_group_ids      = [aws_security_group.jenkins_sg.id]
  key_name                    = aws_key_pair.production_key.key_name
  associate_public_ip_address = true

  iam_instance_profile = aws_iam_instance_profile.jenkins_profile.name

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 8
    encrypted             = false
    delete_on_termination = true

    tags = {
      Name = "Production-Jenkins-Volume"
    }
  }

  tags = {
    Name        = "Production-Jenkins"
    Environment = "Production"
    Role        = "Jenkins"
  }
}
