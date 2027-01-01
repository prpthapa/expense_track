from dotenv import load_dotenv
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker,declarative_base

load_dotenv()

# connecting the database using the DATABASE_URL from the .env file
DATABASE_URL =os.getenv("DATABASE_URL")


# creating the engine for the database connection
engine = create_engine(DATABASE_URL)

# creating a session factory for the database connection
Localsession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# creating a function to get the database session
def get_db():
    db = Localsession()
    try:
        # this give database session to fastapi
        yield db
    finally:
        # always close the database session after use
        db.close()

# creating a base class for the declarative models
Base = declarative_base()
