"""
Cloud-Optimized Database Backup Script

This version is designed for cloud deployment (Railway, Render, etc.)
Automatically uploads backups to cloud storage after creation.

Supports:
- Google Drive
- Dropbox
- AWS S3
- Local storage (fallback)
"""

import os
import subprocess
from datetime import datetime, timedelta
from pathlib import Path
import gzip
import shutil
from typing import Optional
import logging

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('backup.log'),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)


class CloudBackup:
    def __init__(
        self,
        database_url: str,
        backup_dir: str = "/tmp/backups",  # Use /tmp for cloud servers
        retention_days: int = 30,
        compress: bool = True,
        upload_to_cloud: bool = True
    ):
        """
        Initialize cloud backup configuration.
        
        Args:
            database_url: PostgreSQL connection string
            backup_dir: Temporary directory for backups
            retention_days: Days to keep backups
            compress: Whether to compress backups
            upload_to_cloud: Whether to upload to cloud storage
        """
        self.database_url = database_url
        self.backup_dir = Path(backup_dir)
        self.retention_days = retention_days
        self.compress = compress
        self.upload_to_cloud = upload_to_cloud
        
        # Create backup directory if it doesn't exist
        self.backup_dir.mkdir(parents=True, exist_ok=True)
        
        # Parse database URL
        self._parse_database_url()
    
    def _parse_database_url(self):
        """Extract database connection details from URL."""
        from urllib.parse import urlparse
        parsed = urlparse(self.database_url)
        
        self.db_user = parsed.username
        self.db_password = parsed.password
        self.db_host = parsed.hostname
        self.db_port = parsed.port or 5432
        self.db_name = parsed.path.lstrip('/')
        
        logger.info(f"Database: {self.db_name}@{self.db_host}")
    
    def create_backup(self) -> Optional[Path]:
        """Create database backup using pg_dump."""
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_filename = f"coop_backup_{timestamp}.sql"
        backup_path = self.backup_dir / backup_filename
        
        logger.info(f"Starting backup: {backup_filename}")
        
        # Set password in environment
        env = os.environ.copy()
        env['PGPASSWORD'] = self.db_password
        
        try:
            # Build pg_dump command
            cmd = [
                'pg_dump',
                '-h', self.db_host,
                '-p', str(self.db_port),
                '-U', self.db_user,
                '-d', self.db_name,
                '-F', 'p',  # Plain SQL format
                '--no-owner',
                '--no-acl',
                '-f', str(backup_path)
            ]
            
            # Execute backup
            result = subprocess.run(
                cmd,
                env=env,
                capture_output=True,
                text=True,
                timeout=300
            )
            
            if result.returncode != 0:
                logger.error(f"Backup failed: {result.stderr}")
                return None
            
            logger.info(f"Backup created: {backup_path}")
            
            # Compress if enabled
            if self.compress:
                compressed_path = self._compress_backup(backup_path)
                if compressed_path:
                    backup_path.unlink()  # Remove uncompressed
                    return compressed_path
            
            return backup_path
            
        except subprocess.TimeoutExpired:
            logger.error("Backup timed out")
            return None
        except Exception as e:
            logger.error(f"Backup failed: {e}")
            return None
    
    def _compress_backup(self, backup_path: Path) -> Optional[Path]:
        """Compress backup file with gzip."""
        compressed_path = backup_path.with_suffix('.sql.gz')
        
        try:
            logger.info(f"Compressing backup...")
            with open(backup_path, 'rb') as f_in:
                with gzip.open(compressed_path, 'wb') as f_out:
                    shutil.copyfileobj(f_in, f_out)
            
            original_size = backup_path.stat().st_size / (1024 * 1024)
            compressed_size = compressed_path.stat().st_size / (1024 * 1024)
            ratio = (1 - compressed_size / original_size) * 100
            
            logger.info(f"Compressed: {original_size:.2f}MB → {compressed_size:.2f}MB ({ratio:.1f}% reduction)")
            return compressed_path
            
        except Exception as e:
            logger.error(f"Compression failed: {e}")
            return None
    
    def upload_to_google_drive(self, backup_path: Path) -> bool:
        """Upload backup to Google Drive (if configured)."""
        try:
            # Check if credentials exist
            credentials_path = os.getenv('GOOGLE_DRIVE_CREDENTIALS')
            if not credentials_path:
                logger.info("Google Drive credentials not configured, skipping upload")
                return False
            
            from pydrive2.auth import GoogleAuth
            from pydrive2.drive import GoogleDrive
            
            # Authenticate
            gauth = GoogleAuth()
            gauth.ServiceAuth()  # Use service account
            drive = GoogleDrive(gauth)
            
            # Upload file
            folder_id = os.getenv('GOOGLE_DRIVE_FOLDER_ID')
            file_metadata = {'title': backup_path.name}
            if folder_id:
                file_metadata['parents'] = [{'id': folder_id}]
            
            file = drive.CreateFile(file_metadata)
            file.SetContentFile(str(backup_path))
            file.Upload()
            
            logger.info(f"✅ Uploaded to Google Drive: {backup_path.name}")
            return True
            
        except ImportError:
            logger.warning("pydrive2 not installed. Install with: pip install pydrive2")
            return False
        except Exception as e:
            logger.error(f"Google Drive upload failed: {e}")
            return False
    
    def upload_to_s3(self, backup_path: Path) -> bool:
        """Upload backup to AWS S3 (if configured)."""
        try:
            import boto3
            
            # Check if credentials exist
            bucket_name = os.getenv('AWS_S3_BUCKET')
            if not bucket_name:
                logger.info("AWS S3 not configured, skipping upload")
                return False
            
            # Upload to S3
            s3 = boto3.client('s3')
            with open(backup_path, 'rb') as f:
                s3.upload_fileobj(
                    f,
                    bucket_name,
                    f'backups/{backup_path.name}'
                )
            
            logger.info(f"✅ Uploaded to S3: s3://{bucket_name}/backups/{backup_path.name}")
            return True
            
        except ImportError:
            logger.warning("boto3 not installed. Install with: pip install boto3")
            return False
        except Exception as e:
            logger.error(f"S3 upload failed: {e}")
            return False
    
    def cleanup_local_backups(self):
        """Remove old local backups (saves disk space on cloud servers)."""
        try:
            cutoff_date = datetime.now() - timedelta(days=7)  # Keep only 7 days locally
            deleted_count = 0
            
            for backup_file in self.backup_dir.glob("coop_backup_*.sql*"):
                try:
                    timestamp_str = backup_file.stem.split('_', 2)[2].replace('.sql', '')
                    file_date = datetime.strptime(timestamp_str, "%Y%m%d_%H%M%S")
                    
                    if file_date < cutoff_date:
                        backup_file.unlink()
                        deleted_count += 1
                        logger.info(f"Deleted old local backup: {backup_file.name}")
                except (ValueError, IndexError):
                    continue
            
            if deleted_count > 0:
                logger.info(f"Cleaned up {deleted_count} old local backup(s)")
                
        except Exception as e:
            logger.error(f"Cleanup failed: {e}")


def main():
    """Main backup routine for cloud deployment."""
    from dotenv import load_dotenv
    load_dotenv()
    
    database_url = os.getenv('DATABASE_URL')
    if not database_url:
        logger.error("DATABASE_URL not found in environment")
        return
    
    # Initialize backup manager
    backup_manager = CloudBackup(
        database_url=database_url,
        backup_dir="/tmp/backups",  # Temporary storage on cloud server
        retention_days=30,
        compress=True,
        upload_to_cloud=True
    )
    
    try:
        # Create backup
        backup_path = backup_manager.create_backup()
        
        if backup_path:
            # Upload to cloud storage (try all configured options)
            uploaded = False
            
            # Try Google Drive
            if backup_manager.upload_to_google_drive(backup_path):
                uploaded = True
            
            # Try AWS S3
            if backup_manager.upload_to_s3(backup_path):
                uploaded = True
            
            if uploaded:
                logger.info("✅ Backup uploaded to cloud storage")
                # Clean up old local backups to save space
                backup_manager.cleanup_local_backups()
            else:
                logger.warning("⚠️  No cloud storage configured - backup only saved locally")
            
            logger.info("✅ Backup process completed successfully")
        else:
            logger.error("❌ Backup creation failed")
            
    except Exception as e:
        logger.error(f"❌ Backup process failed: {e}")


if __name__ == "__main__":
    main()
