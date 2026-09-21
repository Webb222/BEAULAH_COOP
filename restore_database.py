"""
Database Restore Script for Cooperative Union App

This script restores your PostgreSQL database from a backup file.

DANGER: This will REPLACE all current data with the backup!
Only use this if you need to recover from data loss.
"""

import os
import subprocess
import gzip
from pathlib import Path
from datetime import datetime
import logging
from typing import Optional

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)

logger = logging.getLogger(__name__)


class DatabaseRestore:
    def __init__(self, database_url: str):
        """Initialize database restore configuration."""
        self.database_url = database_url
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
    
    def list_available_backups(self, backup_dir: str = "backups") -> list:
        """List all available backup files."""
        backup_path = Path(backup_dir)
        if not backup_path.exists():
            logger.warning(f"Backup directory not found: {backup_dir}")
            return []
        
        backups = sorted(backup_path.glob("coop_backup_*.sql*"), reverse=True)
        return backups
    
    def restore_from_backup(self, backup_file: Path, drop_existing: bool = False) -> bool:
        """
        Restore database from backup file.
        
        Args:
            backup_file: Path to backup file
            drop_existing: Whether to drop existing tables first
            
        Returns:
            True if restore successful, False otherwise
        """
        if not backup_file.exists():
            logger.error(f"Backup file not found: {backup_file}")
            return False
        
        logger.warning("⚠️  WARNING: This will REPLACE your current database!")
        logger.warning(f"   Restoring from: {backup_file.name}")
        logger.warning(f"   Target database: {self.db_name}@{self.db_host}")
        
        # Confirm action (disabled in script - must be confirmed manually)
        # In production, you might want to add input() here
        
        try:
            # Decompress if needed
            sql_file = backup_file
            temp_file = None
            
            if backup_file.suffix == '.gz':
                logger.info("Decompressing backup...")
                temp_file = backup_file.with_suffix('')
                with gzip.open(backup_file, 'rb') as f_in:
                    with open(temp_file, 'wb') as f_out:
                        f_out.write(f_in.read())
                sql_file = temp_file
            
            # Set password in environment
            env = os.environ.copy()
            env['PGPASSWORD'] = self.db_password
            
            # Drop existing tables if requested
            if drop_existing:
                logger.warning("Dropping existing tables...")
                self._drop_all_tables(env)
            
            # Restore database
            logger.info("Restoring database...")
            cmd = [
                'psql',
                '-h', self.db_host,
                '-p', str(self.db_port),
                '-U', self.db_user,
                '-d', self.db_name,
                '-f', str(sql_file)
            ]
            
            result = subprocess.run(
                cmd,
                env=env,
                capture_output=True,
                text=True,
                timeout=600  # 10 minute timeout
            )
            
            # Clean up temp file
            if temp_file and temp_file.exists():
                temp_file.unlink()
            
            if result.returncode != 0:
                logger.error(f"Restore failed: {result.stderr}")
                return False
            
            logger.info("✅ Database restored successfully")
            return True
            
        except subprocess.TimeoutExpired:
            logger.error("Restore timed out after 10 minutes")
            return False
        except Exception as e:
            logger.error(f"Restore failed: {e}")
            return False
    
    def _drop_all_tables(self, env: dict):
        """Drop all tables in the database (DANGEROUS!)."""
        drop_sql = """
        DO $$ DECLARE
            r RECORD;
        BEGIN
            FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
                EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
            END LOOP;
        END $$;
        """
        
        cmd = [
            'psql',
            '-h', self.db_host,
            '-p', str(self.db_port),
            '-U', self.db_user,
            '-d', self.db_name,
            '-c', drop_sql
        ]
        
        subprocess.run(cmd, env=env, capture_output=True)


def main():
    """Interactive restore menu."""
    from dotenv import load_dotenv
    load_dotenv()
    
    database_url = os.getenv('DATABASE_URL')
    if not database_url:
        logger.error("DATABASE_URL not found in .env file")
        return
    
    restore_manager = DatabaseRestore(database_url)
    
    # List available backups
    backups = restore_manager.list_available_backups()
    
    if not backups:
        logger.error("No backups found in ./backups directory")
        return
    
    logger.info("\nAvailable backups:")
    logger.info("-" * 80)
    for idx, backup in enumerate(backups, 1):
        size = backup.stat().st_size / (1024 * 1024)  # MB
        logger.info(f"  {idx}. {backup.name:<50} {size:>8.2f}MB")
    logger.info("-" * 80)
    
    # In production, add interactive selection
    logger.info("\nTo restore a backup, edit this script and specify the backup file.")
    logger.info("Example:")
    logger.info("  backup_file = Path('backups/coop_backup_20261220_143022.sql.gz')")
    logger.info("  restore_manager.restore_from_backup(backup_file, drop_existing=True)")


if __name__ == "__main__":
    main()
