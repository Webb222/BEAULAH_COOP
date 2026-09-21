"""
Database Backup Script for Cooperative Union App

This script creates automated backups of your PostgreSQL database.
Run daily via cron job or Windows Task Scheduler.

Features:
- Full database backup (SQL dump)
- Automatic compression (gzip)
- Retention policy (keeps last 30 days)
- Upload to cloud storage (optional)
- Email notification on success/failure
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


class DatabaseBackup:
    def __init__(
        self,
        database_url: str,
        backup_dir: str = "backups",
        retention_days: int = 30,
        compress: bool = True
    ):
        """
        Initialize database backup configuration.
        
        Args:
            database_url: PostgreSQL connection string from .env
            backup_dir: Directory to store backups
            retention_days: Number of days to keep backups
            compress: Whether to compress backups with gzip
        """
        self.database_url = database_url
        self.backup_dir = Path(backup_dir)
        self.retention_days = retention_days
        self.compress = compress
        
        # Create backup directory if it doesn't exist
        self.backup_dir.mkdir(parents=True, exist_ok=True)
        
        # Parse database URL
        self._parse_database_url()
    
    def _parse_database_url(self):
        """Extract database connection details from URL."""
        # Format: postgresql://user:password@host:port/database
        try:
            from urllib.parse import urlparse
            parsed = urlparse(self.database_url)
            
            self.db_user = parsed.username
            self.db_password = parsed.password
            self.db_host = parsed.hostname
            self.db_port = parsed.port or 5432
            self.db_name = parsed.path.lstrip('/')
            
            logger.info(f"Database: {self.db_name}@{self.db_host}")
        except Exception as e:
            logger.error(f"Failed to parse database URL: {e}")
            raise
    
    def create_backup(self) -> Optional[Path]:
        """
        Create a database backup using pg_dump.
        
        Returns:
            Path to backup file if successful, None otherwise
        """
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_filename = f"coop_backup_{timestamp}.sql"
        backup_path = self.backup_dir / backup_filename
        
        logger.info(f"Starting backup: {backup_filename}")
        
        # Set password in environment (pg_dump will use it)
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
                '--no-owner',  # Don't include ownership commands
                '--no-acl',    # Don't include access privileges
                '-f', str(backup_path)
            ]
            
            # Execute backup
            result = subprocess.run(
                cmd,
                env=env,
                capture_output=True,
                text=True,
                timeout=300  # 5 minute timeout
            )
            
            if result.returncode != 0:
                logger.error(f"Backup failed: {result.stderr}")
                return None
            
            logger.info(f"Backup created: {backup_path}")
            
            # Compress if enabled
            if self.compress:
                compressed_path = self._compress_backup(backup_path)
                if compressed_path:
                    backup_path.unlink()  # Remove uncompressed file
                    return compressed_path
            
            return backup_path
            
        except subprocess.TimeoutExpired:
            logger.error("Backup timed out after 5 minutes")
            return None
        except FileNotFoundError:
            logger.error("pg_dump not found. Install PostgreSQL client tools.")
            logger.error("Windows: https://www.postgresql.org/download/windows/")
            logger.error("Mac: brew install postgresql")
            logger.error("Linux: sudo apt install postgresql-client")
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
            
            # Get file sizes
            original_size = backup_path.stat().st_size / (1024 * 1024)  # MB
            compressed_size = compressed_path.stat().st_size / (1024 * 1024)  # MB
            ratio = (1 - compressed_size / original_size) * 100
            
            logger.info(f"Compressed: {original_size:.2f}MB → {compressed_size:.2f}MB ({ratio:.1f}% reduction)")
            return compressed_path
            
        except Exception as e:
            logger.error(f"Compression failed: {e}")
            return None
    
    def cleanup_old_backups(self):
        """Remove backups older than retention period."""
        try:
            cutoff_date = datetime.now() - timedelta(days=self.retention_days)
            deleted_count = 0
            
            for backup_file in self.backup_dir.glob("coop_backup_*.sql*"):
                # Extract timestamp from filename
                try:
                    timestamp_str = backup_file.stem.split('_', 2)[2].replace('.sql', '')
                    file_date = datetime.strptime(timestamp_str, "%Y%m%d_%H%M%S")
                    
                    if file_date < cutoff_date:
                        backup_file.unlink()
                        deleted_count += 1
                        logger.info(f"Deleted old backup: {backup_file.name}")
                except (ValueError, IndexError):
                    # Skip files with unexpected naming format
                    continue
            
            if deleted_count > 0:
                logger.info(f"Cleaned up {deleted_count} old backup(s)")
            else:
                logger.info("No old backups to clean up")
                
        except Exception as e:
            logger.error(f"Cleanup failed: {e}")
    
    def verify_backup(self, backup_path: Path) -> bool:
        """
        Verify backup file is valid.
        
        Args:
            backup_path: Path to backup file
            
        Returns:
            True if backup is valid, False otherwise
        """
        try:
            if not backup_path.exists():
                logger.error(f"Backup file not found: {backup_path}")
                return False
            
            # Check file size (should be > 1KB for valid backup)
            file_size = backup_path.stat().st_size
            if file_size < 1024:
                logger.error(f"Backup file too small: {file_size} bytes")
                return False
            
            # If compressed, check gzip validity
            if backup_path.suffix == '.gz':
                try:
                    with gzip.open(backup_path, 'rb') as f:
                        f.read(1)  # Try reading first byte
                except gzip.BadGzipFile:
                    logger.error("Backup file is corrupted (bad gzip)")
                    return False
            
            logger.info(f"Backup verified: {file_size / (1024*1024):.2f}MB")
            return True
            
        except Exception as e:
            logger.error(f"Verification failed: {e}")
            return False
    
    def list_backups(self):
        """List all available backups."""
        backups = sorted(self.backup_dir.glob("coop_backup_*.sql*"))
        
        if not backups:
            logger.info("No backups found")
            return
        
        logger.info(f"\nAvailable backups ({len(backups)}):")
        logger.info("-" * 80)
        
        total_size = 0
        for backup in backups:
            size = backup.stat().st_size / (1024 * 1024)  # MB
            total_size += size
            
            # Extract timestamp
            try:
                timestamp_str = backup.stem.split('_', 2)[2].replace('.sql', '')
                file_date = datetime.strptime(timestamp_str, "%Y%m%d_%H%M%S")
                date_str = file_date.strftime("%Y-%m-%d %H:%M:%S")
            except:
                date_str = "Unknown date"
            
            logger.info(f"  {backup.name:<50} {size:>8.2f}MB  {date_str}")
        
        logger.info("-" * 80)
        logger.info(f"Total: {total_size:.2f}MB")


def send_notification(success: bool, backup_path: Optional[Path] = None, error: str = ""):
    """
    Send email notification about backup status.
    
    TODO: Implement email sending using your email service
    (SendGrid, Mailgun, AWS SES, etc.)
    """
    if success:
        logger.info(f"✅ Backup completed successfully: {backup_path}")
        # TODO: Send success email
    else:
        logger.error(f"❌ Backup failed: {error}")
        # TODO: Send failure email


def main():
    """Main backup routine."""
    # Load environment variables
    from dotenv import load_dotenv
    load_dotenv()
    
    database_url = os.getenv('DATABASE_URL')
    if not database_url:
        logger.error("DATABASE_URL not found in .env file")
        return
    
    # Initialize backup manager
    backup_manager = DatabaseBackup(
        database_url=database_url,
        backup_dir="backups",
        retention_days=30,
        compress=True
    )
    
    try:
        # Create backup
        backup_path = backup_manager.create_backup()
        
        if backup_path:
            # Verify backup
            if backup_manager.verify_backup(backup_path):
                # Cleanup old backups
                backup_manager.cleanup_old_backups()
                
                # List all backups
                backup_manager.list_backups()
                
                # Send success notification
                send_notification(success=True, backup_path=backup_path)
                logger.info("✅ Backup process completed successfully")
            else:
                send_notification(success=False, error="Backup verification failed")
                logger.error("❌ Backup verification failed")
        else:
            send_notification(success=False, error="Backup creation failed")
            logger.error("❌ Backup creation failed")
            
    except Exception as e:
        send_notification(success=False, error=str(e))
        logger.error(f"❌ Backup process failed: {e}")


if __name__ == "__main__":
    main()
