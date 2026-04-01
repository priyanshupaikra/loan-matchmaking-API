from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime
import pandas as pd
import json
from enum import Enum

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI(title="Loan Matchmaking API", version="1.0.0")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Data Models
class CreditScoreCategory(str, Enum):
    GOOD = "Good"
    BAD = "Bad"
    UGLY = "Ugly"

class InterestRateCategory(str, Enum):
    LOW = "Low"
    NORMAL = "Normal"
    HIGH = "High"

class MatchType(str, Enum):
    FULL_MATCH = "Full Match"
    PARTIAL_MATCH = "Partial Match"
    NO_MATCH = "No Match"

class Customer(BaseModel):
    customer_id: str
    name: str
    location: str
    credit_score_category: CreditScoreCategory
    loan_amount: int

class Company(BaseModel):
    company_id: str
    company_name: str
    accepts_credit_score: List[CreditScoreCategory]
    max_loan_amount: int
    interest_rate_category: InterestRateCategory
    locations_served: List[str]

class MatchResult(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    customer_id: str
    customer_name: str
    company_id: str
    company_name: str
    match_type: MatchType
    match_score: float
    reasons: List[str]
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class MatchStats(BaseModel):
    total_customers: int
    total_companies: int
    total_matches: int
    full_matches: int
    partial_matches: int
    no_matches: int
    match_percentage: float
    top_companies: List[Dict[str, Any]]

# Global data storage
customers_data: List[Customer] = []
companies_data: List[Company] = []
matches_data: List[MatchResult] = []

def load_csv_data():
    """Load and parse CSV data"""
    global customers_data, companies_data
    
    try:
        # Get CSV file paths from environment or use default relative paths
        customers_csv_path = os.environ.get('CUSTOMERS_CSV_PATH', './data/customers.csv')
        companies_csv_path = os.environ.get('COMPANIES_CSV_PATH', './data/companies.csv')
        
        # Load customers data
        customers_df = pd.read_csv(customers_csv_path)
        customers_data = []
        for _, row in customers_df.iterrows():
            customer = Customer(
                customer_id=str(row['CustomerID']),
                name=row['Name'],
                location=row['Location'],
                credit_score_category=CreditScoreCategory(row['CreditScoreCategory']),
                loan_amount=int(row['LoanAmount'])
            )
            customers_data.append(customer)
        
        # Load companies data with flexible parsing
        companies_df = pd.read_csv(companies_csv_path)
        companies_data = []
        
        # Try to parse the CSV data dynamically
        for _, row in companies_df.iterrows():
            try:
                # Handle different CSV formats flexibly
                company_id = str(row.get('CompanyID', row.get('company_id', '')))
                company_name = str(row.get('CompanyName', row.get('company_name', '')))
                
                # Parse credit scores - handle various formats
                credit_scores_raw = row.get('AcceptsCreditScore', row.get('accepts_credit_score', 'Good'))
                if isinstance(credit_scores_raw, str):
                    if ',' in credit_scores_raw:
                        credit_scores = [score.strip().strip('"') for score in credit_scores_raw.split(',')]
                    else:
                        credit_scores = [credit_scores_raw.strip()]
                else:
                    credit_scores = ['Good']  # Default
                
                # Parse max loan amount
                max_loan = row.get('MaxLoanAmount', row.get('max_loan_amount', 1000000))
                if isinstance(max_loan, str):
                    # Extract numbers from string
                    import re
                    numbers = re.findall(r'\d+', str(max_loan))
                    max_loan = int(numbers[0]) if numbers else 1000000
                
                # Parse interest rate category
                interest_rate = row.get('InterestRateCategory', row.get('interest_rate_category', 'Normal'))
                if isinstance(interest_rate, str):
                    interest_rate = interest_rate.strip()
                
                # Parse locations served
                locations_raw = row.get('LocationServed', row.get('locations_served', 'All'))
                if isinstance(locations_raw, str):
                    if locations_raw.strip().strip('"') == 'All':
                        locations = ['All']
                    elif ',' in locations_raw:
                        locations = [loc.strip().strip('"') for loc in locations_raw.split(',')]
                    else:
                        locations = [locations_raw.strip().strip('"')]
                else:
                    locations = ['All']
                
                # Create company object
                company = Company(
                    company_id=company_id,
                    company_name=company_name,
                    accepts_credit_score=[CreditScoreCategory(score) for score in credit_scores if score in ['Good', 'Bad', 'Ugly']],
                    max_loan_amount=int(max_loan),
                    interest_rate_category=InterestRateCategory(interest_rate) if interest_rate in ['Low', 'Normal', 'High'] else InterestRateCategory.NORMAL,
                    locations_served=locations
                )
                companies_data.append(company)
                
            except Exception as e:
                logger.warning(f"Error parsing company row {row.to_dict()}: {e}")
                continue
        
        # If no companies were loaded successfully, use fallback data
        if not companies_data:
            logger.warning("No companies loaded from CSV, using fallback data")
            fallback_companies = [
                {
                    "company_id": "C01",
                    "company_name": "India Shelter Home Loans",
                    "accepts_credit_score": ["Good"],
                    "max_loan_amount": 10000000,
                    "interest_rate_category": "Low",
                    "locations_served": ["All"]
                },
                {
                    "company_id": "C02",
                    "company_name": "QuickFund Capital",
                    "accepts_credit_score": ["Good", "Bad"],
                    "max_loan_amount": 500000,
                    "interest_rate_category": "Normal",
                    "locations_served": ["Delhi", "Mumbai", "Bangalore"]
                }
            ]
            
            for record in fallback_companies:
                company = Company(
                    company_id=record["company_id"],
                    company_name=record["company_name"],
                    accepts_credit_score=[CreditScoreCategory(score) for score in record["accepts_credit_score"]],
                    max_loan_amount=record["max_loan_amount"],
                    interest_rate_category=InterestRateCategory(record["interest_rate_category"]),
                    locations_served=record["locations_served"]
                )
                companies_data.append(company)
        
        logger.info(f"Loaded {len(customers_data)} customers and {len(companies_data)} companies")
        
    except Exception as e:
        logger.error(f"Error loading CSV data: {e}")
        raise e

def calculate_match(customer: Customer, company: Company) -> MatchResult:
    """Calculate match between customer and company"""
    reasons = []
    match_score = 0.0
    
    # Check credit score match
    credit_match = customer.credit_score_category in company.accepts_credit_score
    if credit_match:
        match_score += 0.4
        reasons.append(f"Credit score '{customer.credit_score_category}' is accepted")
    else:
        reasons.append(f"Credit score '{customer.credit_score_category}' is not accepted")
    
    # Check loan amount match
    amount_match = customer.loan_amount <= company.max_loan_amount
    if amount_match:
        match_score += 0.4
        reasons.append(f"Loan amount ₹{customer.loan_amount:,} is within limit ₹{company.max_loan_amount:,}")
    else:
        reasons.append(f"Loan amount ₹{customer.loan_amount:,} exceeds limit ₹{company.max_loan_amount:,}")
    
    # Check location match
    location_match = "All" in company.locations_served or customer.location in company.locations_served
    if location_match:
        match_score += 0.2
        reasons.append(f"Location '{customer.location}' is served")
    else:
        reasons.append(f"Location '{customer.location}' is not served")
    
    # Determine match type
    if match_score >= 0.8:
        match_type = MatchType.FULL_MATCH
    elif match_score >= 0.4:
        match_type = MatchType.PARTIAL_MATCH
    else:
        match_type = MatchType.NO_MATCH
    
    return MatchResult(
        customer_id=customer.customer_id,
        customer_name=customer.name,
        company_id=company.company_id,
        company_name=company.company_name,
        match_type=match_type,
        match_score=match_score,
        reasons=reasons
    )

# API Endpoints
@api_router.get("/")
async def root():
    return {"message": "Loan Matchmaking API"}

@api_router.get("/customers", response_model=List[Customer])
async def get_customers():
    """Get all customers"""
    if not customers_data:
        load_csv_data()
    return customers_data

@api_router.get("/companies", response_model=List[Company])
async def get_companies():
    """Get all companies"""
    if not companies_data:
        load_csv_data()
    return companies_data

@api_router.post("/match")
async def run_matching():
    """Run the matchmaking algorithm"""
    global matches_data
    
    if not customers_data or not companies_data:
        load_csv_data()
    
    matches_data = []
    
    for customer in customers_data:
        for company in companies_data:
            match_result = calculate_match(customer, company)
            matches_data.append(match_result)
    
    # Store matches in MongoDB
    try:
        matches_dict = [match.dict() for match in matches_data]
        await db.matches.delete_many({})  # Clear previous matches
        await db.matches.insert_many(matches_dict)
    except Exception as e:
        logger.error(f"Error storing matches: {e}")
    
    return {"message": f"Matching completed. Generated {len(matches_data)} match results."}

@api_router.get("/matches", response_model=List[MatchResult])
async def get_matches(match_type: Optional[MatchType] = None, customer_id: Optional[str] = None):
    """Get all match results with optional filtering"""
    global matches_data
    if not matches_data:
        # Try to load from database
        try:
            db_matches = await db.matches.find().to_list(length=None)
            matches_data = [MatchResult(**match) for match in db_matches]
        except Exception as e:
            logger.error(f"Error loading matches from DB: {e}")
            return []
    
    filtered_matches = matches_data
    
    if match_type:
        filtered_matches = [m for m in filtered_matches if m.match_type == match_type]
    
    if customer_id:
        filtered_matches = [m for m in filtered_matches if m.customer_id == customer_id]
    
    return filtered_matches

@api_router.get("/stats", response_model=MatchStats)
async def get_match_stats():
    """Get matching statistics"""
    global matches_data
    if not matches_data:
        # Try to load from database
        try:
            db_matches = await db.matches.find().to_list(length=None)
            matches_data = [MatchResult(**match) for match in db_matches]
        except Exception as e:
            logger.error(f"Error loading matches from DB: {e}")
    
    if not customers_data or not companies_data:
        load_csv_data()
    
    total_matches = len(matches_data)
    full_matches = len([m for m in matches_data if m.match_type == MatchType.FULL_MATCH])
    partial_matches = len([m for m in matches_data if m.match_type == MatchType.PARTIAL_MATCH])
    no_matches = len([m for m in matches_data if m.match_type == MatchType.NO_MATCH])
    
    match_percentage = (full_matches + partial_matches) / total_matches * 100 if total_matches > 0 else 0
    
    # Calculate top companies by match count
    company_matches = {}
    for match in matches_data:
        if match.match_type in [MatchType.FULL_MATCH, MatchType.PARTIAL_MATCH]:
            if match.company_id not in company_matches:
                company_matches[match.company_id] = {
                    "company_id": match.company_id,
                    "company_name": match.company_name,
                    "match_count": 0
                }
            company_matches[match.company_id]["match_count"] += 1
    
    top_companies = sorted(company_matches.values(), key=lambda x: x["match_count"], reverse=True)[:5]
    
    return MatchStats(
        total_customers=len(customers_data),
        total_companies=len(companies_data),
        total_matches=total_matches,
        full_matches=full_matches,
        partial_matches=partial_matches,
        no_matches=no_matches,
        match_percentage=round(match_percentage, 2),
        top_companies=top_companies
    )

@api_router.get("/export")
async def export_matches(match_type: Optional[MatchType] = None):
    """Export matches to CSV format"""
    filtered_matches = matches_data
    
    if match_type:
        filtered_matches = [m for m in filtered_matches if m.match_type == match_type]
    
    # Convert to DataFrame for easy CSV export
    export_data = []
    for match in filtered_matches:
        export_data.append({
            "Customer ID": match.customer_id,
            "Customer Name": match.customer_name,
            "Company ID": match.company_id,
            "Company Name": match.company_name,
            "Match Type": match.match_type,
            "Match Score": match.match_score,
            "Reasons": "; ".join(match.reasons),
            "Timestamp": match.timestamp.isoformat()
        })
    
    return {"data": export_data}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def startup_event():
    """Load CSV data on startup"""
    load_csv_data()
    logger.info("Application started and CSV data loaded")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()