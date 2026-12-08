
# RDS DB Subnet Group
resource "aws_db_subnet_group" "production_db_subnet_group" {
  name = "production-db-subnet-group"

  subnet_ids = [
    aws_subnet.private_subnet.id,
    aws_subnet.private_subnet_2.id
  ]

  tags = {
    Name        = "Production-DB-Subnet-Group"
    Environment = "Production"
  }
}

# Production RDS MySQL
resource "aws_db_instance" "production_mysql" {
  identifier = "production-mysql-db"

  # Engine
  engine         = "mysql"
  engine_version = "8.4.11"

  instance_class = "db.t3.micro"

  # Database
  db_name  = "cinema_db"
  username = "dbadmin"
  password = var.db_password
  port     = 3306

  # Storage
  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  # Network
  db_subnet_group_name   = aws_db_subnet_group.production_db_subnet_group.name
  vpc_security_group_ids = [aws_security_group.rds_sg.id]

  availability_zone   = "us-east-1a"
  publicly_accessible = false
  multi_az            = false

  # Monitoring
  monitoring_interval = 0

  # Backup Disabled
  backup_retention_period = 0
  skip_final_snapshot     = true
  deletion_protection     = false

  # Certificate
  ca_cert_identifier = "rds-ca-rsa2048-g1"

  # Maintenance
  auto_minor_version_upgrade = true
  copy_tags_to_snapshot      = true

  tags = {
    Name        = "Production-MySQL"
    Environment = "Production"
  }
}
