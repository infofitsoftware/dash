import os
import sys
from pathlib import Path

def test_imports():
    """Test if all required modules can be imported"""
    print("Testing Python imports...")
    try:
        import fastapi
        import uvicorn
        import pydantic
        import boto3
        import pyathena
        from dotenv import load_dotenv
        print("[PASS] All required modules can be imported")
        return True
    except ImportError as e:
        print(f"[FAIL] Import error: {e}")
        print("   Run: pip install -r requirements.txt")
        return False

def test_env_file():
    """Test if .env file exists"""
    print("\nTesting environment file...")
    root_env = Path(__file__).resolve().parents[1] / ".env"
    if root_env.exists():
        print("[PASS] .env file exists")
        return True
    else:
        print("[WARN] .env file not found")
        print("   Create a root .env and add your AWS credentials")
        return False

def test_env_variables():
    """Test if required environment variables are set"""
    print("\nTesting environment variables...")
    from dotenv import load_dotenv
    root_env = Path(__file__).resolve().parents[1] / ".env"
    load_dotenv(root_env)

    aws_region = os.getenv("AWS_REGION")
    aws_profile = os.getenv("AWS_PROFILE") or os.getenv("AWS_DEFAULT_PROFILE")
    aws_access_key = os.getenv("AWS_ACCESS_KEY_ID")
    aws_secret_key = os.getenv("AWS_SECRET_ACCESS_KEY")

    missing = []
    if not aws_region:
        missing.append("AWS_REGION")

    # Accept either SSO profile or static access keys
    if not aws_profile:
        if not aws_access_key:
            missing.append("AWS_ACCESS_KEY_ID")
        if not aws_secret_key:
            missing.append("AWS_SECRET_ACCESS_KEY")

    if missing:
        print(f"[FAIL] Missing environment variables: {', '.join(missing)}")
        print("   Set AWS_PROFILE for SSO or AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY for static keys")
        return False

    if aws_profile:
        print(f"[PASS] AWS_PROFILE set ({aws_profile}); using SSO/default chain")
    else:
        print("[PASS] AWS access keys set; using static credentials")
    return True

def test_database_service():
    """Test if DatabaseService can be instantiated"""
    print("\nTesting DatabaseService...")
    try:
        from database_service import DatabaseService
        db = DatabaseService()
        print("[PASS] DatabaseService can be instantiated")
        return True
    except ValueError as e:
        print(f"[FAIL] DatabaseService error: {e}")
        return False
    except Exception as e:
        print(f"[WARN] DatabaseService error (may be connection issue): {e}")
        print("   This is OK if database is not accessible yet")
        return True  # Not a blocker for setup

def test_database_connection():
    """Test if Athena connection works"""
    print("\nTesting Athena connection...")
    try:
        from database_service import DatabaseService
        db = DatabaseService()
        conn = db.get_connection()
        conn.close()
        print("[PASS] Athena connection successful")
        return True
    except Exception as e:
        print(f"[WARN] Athena connection failed: {e}")
        print("   Make sure:")
        print("   - AWS credentials in .env are correct")
        print("   - Athena workgroup/output S3 are accessible")
        return False

def main():
    print("=" * 60)
    print("Project Setup Verification")
    print("=" * 60)
    
    results = []
    results.append(("Imports", test_imports()))
    results.append(("Environment File", test_env_file()))
    results.append(("Environment Variables", test_env_variables()))
    results.append(("DatabaseService", test_database_service()))
    results.append(("Database Connection", test_database_connection()))
    
    print("\n" + "=" * 60)
    print("Summary")
    print("=" * 60)
    
    for name, result in results:
        status = "[PASS]" if result else "[FAIL]"
        print(f"{status} - {name}")

    all_passed = all(result for _, result in results)

    if all_passed:
        print("\nAll tests passed! Project is ready to run.")
    else:
        print("\nSome tests failed. Please fix the issues above.")
        print("   See README.md or SETUP.md for detailed instructions.")
    
    return 0 if all_passed else 1

if __name__ == "__main__":
    sys.exit(main())

