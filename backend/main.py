import os
import configparser
import json
import requests
import pandas as pd
from typing import List, Optional
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import datetime, timedelta
import random
import string

app = FastAPI(title="OCBC Banking CRM")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load Config
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
config_path = os.path.join(BASE_DIR, "..", "config.ini")
print(f"Loading config from: {config_path}")
config = configparser.ConfigParser()
config.read(config_path)

CLIENT_ID = config.get("GENESYS_CLOUD", "CLIENT_ID", fallback="")
CLIENT_SECRET = config.get("GENESYS_CLOUD", "CLIENT_SECRET", fallback="")
REGION = config.get("GENESYS_CLOUD", "REGION", fallback="mypurecloud.com")
PROFILE_TABLE_ID = config.get("GENESYS_CLOUD", "PROFILE_TABLE_ID", fallback="")
CASE_TABLE_ID = config.get("GENESYS_CLOUD", "CASE_TABLE_ID", fallback="")

print(f"CLIENT_ID loaded: {CLIENT_ID[:5]}...")
print(f"REGION loaded: {REGION}")

def get_access_token():
    url = f"https://login.{REGION}/oauth/token"
    auth = (CLIENT_ID, CLIENT_SECRET)
    data = {"grant_type": "client_credentials"}
    response = requests.post(url, data=data, auth=auth)
    if response.status_code != 200:
        raise HTTPException(status_code=401, detail=f"Failed to authenticate with Genesys Cloud: {response.text}")
    return response.json()["access_token"]

def send_sms(to_address, message):
    token = get_access_token()
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    
    # First Endpoint: Get CEO Token
    token_url = f"https://api.{REGION}/api/v2/integrations/actions/custom_-_d54a7391-06f3-4966-9091-69078dcbba2c/test?flatten=true"
    token_payload = {"ceo_user":"rohitr.gupta@orange.com","ceo_password":"3Dj#ltpNxto*"}
    
    print(f"DEBUG: Calling First Endpoint: {token_url}")
    print(f"DEBUG: Token Payload: {json.dumps(token_payload)}")
    
    token_res = requests.post(token_url, headers=headers, json=token_payload)
    print(f"DEBUG: Token Response Status: {token_res.status_code}")
    print(f"DEBUG: Token Response Body: {token_res.text}")
    
    if token_res.status_code != 200:
        print(f"Failed to get CEO token: {token_res.text}")
        return False
    
    ceo_token = token_res.json().get("finalResult", {}).get("access_token")
    if not ceo_token:
        print("CEO token (access_token) not found in response")
        return False

    # Second Endpoint: Send SMS
    sms_url = f"https://api.{REGION}/api/v2/integrations/actions/custom_-_9aae63a4-c836-4a17-947d-c5bcf5b1b4d2/test?flatten=true"
    sms_payload = {
        "toAddress": to_address,
        "textBody": message,
        "encodingType": "UCS2",
        "token": ceo_token
    }
    
    print(f"DEBUG: Calling Second Endpoint: {sms_url}")
    print(f"DEBUG: SMS Payload: {json.dumps(sms_payload)}")
    
    sms_res = requests.post(sms_url, headers=headers, json=sms_payload)
    print(f"DEBUG: SMS Response Status: {sms_res.status_code}")
    print(f"DEBUG: SMS Response Body: {sms_res.text}")
    
    if sms_res.status_code == 200:
        return True
    else:
        print(f"Failed to send SMS: {sms_res.text}")
        return False

@app.get("/profiles", response_model=List[dict])
def get_profiles():
    token = get_access_token()
    url = f"https://api.{REGION}/api/v2/flows/datatables/{PROFILE_TABLE_ID}/rows?pageSize=500&showbrief=false"
    headers = {"Authorization": f"Bearer {token}"}
    response = requests.get(url, headers=headers)
    if response.status_code != 200:
        raise HTTPException(status_code=response.status_code, detail=f"Error fetching profiles: {response.text}")
    return response.json().get("entities", [])

@app.get("/profiles/{profile_id}")
def get_profile(profile_id: str):
    token = get_access_token()
    url = f"https://api.{REGION}/api/v2/flows/datatables/{PROFILE_TABLE_ID}/rows/{profile_id}?showbrief=false"
    headers = {"Authorization": f"Bearer {token}"}
    response = requests.get(url, headers=headers)
    if response.status_code != 200:
        raise HTTPException(status_code=response.status_code, detail=f"Error fetching profile: {response.text}")
    return response.json()

def update_datatable_row(table_id: str, row_id: str, updates: dict):
    token = get_access_token()
    url_get = f"https://api.{REGION}/api/v2/flows/datatables/{table_id}/rows/{row_id}?showbrief=false"
    headers = {"Authorization": f"Bearer {token}"}
    res_get = requests.get(url_get, headers=headers)
    if res_get.status_code != 200:
        raise HTTPException(status_code=res_get.status_code, detail=f"Row not found: {res_get.text}")
    
    existing = res_get.json()
    for key in ["selfUri"]:
        existing.pop(key, None)
    
    existing.update(updates)
    
    url_put = f"https://api.{REGION}/api/v2/flows/datatables/{table_id}/rows/{row_id}"
    headers_put = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    res_put = requests.put(url_put, headers=headers_put, json=existing)
    
    if res_put.status_code not in [200, 204]:
        raise HTTPException(status_code=res_put.status_code, detail=f"Update failed: {res_put.text}")
    return {"message": "Success"}

def create_datatable_row(table_id: str, row_data: dict):
    token = get_access_token()
    url = f"https://api.{REGION}/api/v2/flows/datatables/{table_id}/rows"
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    response = requests.post(url, headers=headers, json=row_data)
    if response.status_code not in [200, 201]:
        raise HTTPException(status_code=response.status_code, detail=f"Creation failed: {response.text}")
    return response.json()

@app.get("/cases", response_model=List[dict])
def get_cases(cid: Optional[str] = None):
    token = get_access_token()
    url = f"https://api.{REGION}/api/v2/flows/datatables/{CASE_TABLE_ID}/rows?pageSize=500&showbrief=false"
    headers = {"Authorization": f"Bearer {token}"}
    response = requests.get(url, headers=headers)
    if response.status_code != 200:
        raise HTTPException(status_code=response.status_code, detail=f"Error fetching cases: {response.text}")
    entities = response.json().get("entities", [])
    if cid:
        return [e for e in entities if e.get("cid") == cid]
    return entities

@app.post("/profiles/{profile_id}/cases")
def create_case(profile_id: str, case_data: dict):
    case_description = case_data.get("case_description", "")
    if len(case_description) > 300:
        raise HTTPException(status_code=400, detail="Description too long (max 300 chars)")
    
    case_id = ''.join(random.choices(string.digits, k=8))
    new_case = {
        "key": case_id,
        "cid": profile_id,
        "case_description": case_description,
        "case_status": "pending"
    }
    create_datatable_row(CASE_TABLE_ID, new_case)
    return {"message": "Case created successfully", "case_id": case_id}

@app.post("/profiles/{profile_id}/generate-tpin")
def generate_tpin(profile_id: str):
    new_tpin = ''.join(random.choices(string.digits, k=4))
    exp_date = (datetime.now() + timedelta(days=90)).strftime("%Y%m%d")
    
    # Update DataTable
    update_datatable_row(PROFILE_TABLE_ID, profile_id, {
        "tpin": new_tpin,
        "tpin_exp_date": exp_date,
        "tpin_exp_flag": "no"
    })
    
    # Fetch profile to get mobile and account number
    profile = get_profile(profile_id)
    mobile = profile.get("registered_mobile_number", "")
    acc_num = profile.get("account_number", "")
    last_4 = acc_num[-4:] if len(acc_num) >= 4 else acc_num
    
    sms_message = f"Your new generated TPIN is {new_tpin} for account number ending with {last_4}. Thanks for banking with OCBC."
    
    sms_sent = False
    if mobile:
        sms_sent = send_sms(mobile, sms_message)
    
    return {
        "message": "TPIN generated successfully", 
        "tpin": new_tpin, 
        "sms_sent": sms_sent
    }

@app.post("/profiles/{profile_id}/block-card")
def block_card(profile_id: str):
    # Update DataTable
    update_datatable_row(PROFILE_TABLE_ID, profile_id, {
        "customer_card_status": "blocked"
    })
    
    # Fetch profile to get mobile and card number
    profile = get_profile(profile_id)
    mobile = profile.get("registered_mobile_number", "")
    card_num = profile.get("customer_card_number", "")
    
    # Get last 4 of card number
    last_4_card = card_num[-4:] if len(card_num) >= 4 else card_num
    
    sms_message = f"Your card ending with {last_4_card} is blocked successfully. Please relax now. Thanks for banking with OCBC."
    
    sms_sent = False
    if mobile:
        sms_sent = send_sms(mobile, sms_message)
        
    return {"message": "Card blocked successfully", "sms_sent": sms_sent}

@app.post("/profiles/{profile_id}/unblock-card")
def unblock_card(profile_id: str):
    # Update DataTable
    update_datatable_row(PROFILE_TABLE_ID, profile_id, {
        "customer_card_status": "active"
    })
    
    # Fetch profile to get mobile and card number
    profile = get_profile(profile_id)
    mobile = profile.get("registered_mobile_number", "")
    card_num = profile.get("customer_card_number", "")
    
    # Get last 4 of card number
    last_4_card = card_num[-4:] if len(card_num) >= 4 else card_num
    
    sms_message = f"Your card ending with {last_4_card} is un-blocked successfully. Please use it again now. Thanks for banking with OCBC."
    
    sms_sent = False
    if mobile:
        sms_sent = send_sms(mobile, sms_message)
        
    return {"message": "Card unblocked successfully", "sms_sent": sms_sent}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
