-- ==============================================================================
-- HISAB KITAB - CLOUD KHATABOOK & PARTY LEDGER DATABASE SCHEMA
-- Modeled after Shashwat Group SAAS CRM (Supabase / PostgreSQL compatible)
-- Supports Multi-Business (Firms), Parties (Customers/Suppliers),
-- Ledger Transactions (You Gave / You Got), Bills, Cashbook & Cloudinary Drive
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Businesses / Firms (Multi-Khata Support)
CREATE TABLE IF NOT EXISTS businesses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slug VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    owner_name VARCHAR(200),
    phone VARCHAR(50),
    upi_id VARCHAR(150),
    gstin VARCHAR(50),
    address TEXT,
    currency VARCHAR(10) DEFAULT 'INR',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. CRM Users (Cross-device login & role-based access, compatible with Shashwat CRM)
CREATE TABLE IF NOT EXISTS crm_users (
    id TEXT PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name VARCHAR(200),
    phone VARCHAR(50),
    role VARCHAR(100) DEFAULT 'Owner',
    account_type VARCHAR(30) DEFAULT 'owner', -- 'owner' | 'staff'
    business_id UUID REFERENCES businesses(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Parties (Customers & Suppliers - Khatabook Parties Module)
CREATE TABLE IF NOT EXISTS parties (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    email VARCHAR(255),
    party_type VARCHAR(30) NOT NULL DEFAULT 'customer', -- 'customer' | 'supplier'
    address TEXT,
    gstin VARCHAR(50),
    opening_balance NUMERIC(14, 2) DEFAULT 0.00,
    opening_type VARCHAR(10) DEFAULT 'gave', -- 'gave' (to get) | 'got' (to give)
    credit_limit NUMERIC(14, 2) DEFAULT 0.00,
    reminder_date DATE,
    notes TEXT,
    is_archived BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Ledger Transactions (You Gave ₹ / You Got ₹)
CREATE TABLE IF NOT EXISTS ledger_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    party_id UUID NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
    tx_type VARCHAR(10) NOT NULL, -- 'gave' (Udhar / Debit) | 'got' (Jama / Credit)
    amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
    payment_mode VARCHAR(50) DEFAULT 'Cash', -- 'Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card'
    tx_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    notes TEXT,
    bill_number VARCHAR(100),
    attachment_url TEXT, -- Cloudinary secure URL
    attachment_public_id TEXT, -- Cloudinary public_id for management
    created_by VARCHAR(200),
    is_deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Cashbook Entries (Daily Cash In / Cash Out)
CREATE TABLE IF NOT EXISTS cashbook_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    entry_type VARCHAR(10) NOT NULL, -- 'in' | 'out'
    amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
    payment_mode VARCHAR(50) DEFAULT 'Cash',
    category VARCHAR(100) DEFAULT 'General',
    party_id UUID REFERENCES parties(id) ON DELETE SET NULL,
    notes TEXT,
    attachment_url TEXT,
    entry_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Bills & Invoices
CREATE TABLE IF NOT EXISTS bills (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    party_id UUID REFERENCES parties(id) ON DELETE SET NULL,
    bill_number VARCHAR(100) NOT NULL,
    bill_type VARCHAR(30) DEFAULT 'sale', -- 'sale' | 'purchase'
    subtotal NUMERIC(14, 2) DEFAULT 0.00,
    gst_amount NUMERIC(14, 2) DEFAULT 0.00,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    paid_amount NUMERIC(14, 2) DEFAULT 0.00,
    status VARCHAR(30) DEFAULT 'unpaid', -- 'paid' | 'partial' | 'unpaid'
    items JSONB DEFAULT '[]'::jsonb,
    bill_date DATE DEFAULT CURRENT_DATE,
    pdf_url TEXT, -- Cloudinary Drive URL
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Cloud Drive Files (Cloudinary Drive Metadata - mirrors Shashwat CRM drive_files)
CREATE TABLE IF NOT EXISTS drive_files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID REFERENCES businesses(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    title TEXT,
    folder_category VARCHAR(100) DEFAULT 'Receipts', -- 'Receipts', 'Bills', 'Statements', 'Backups'
    drive_provider VARCHAR(50) DEFAULT 'cloudinary',
    drive_file_id TEXT,
    web_view_link TEXT,
    file_size_kb NUMERIC(10, 2) DEFAULT 0,
    entity_type VARCHAR(50),
    entity_id UUID,
    is_deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_parties_business ON parties(business_id);
CREATE INDEX IF NOT EXISTS idx_parties_type ON parties(party_type);
CREATE INDEX IF NOT EXISTS idx_ledger_party ON ledger_transactions(party_id);
CREATE INDEX IF NOT EXISTS idx_ledger_business ON ledger_transactions(business_id);
CREATE INDEX IF NOT EXISTS idx_cashbook_business ON cashbook_entries(business_id);
CREATE INDEX IF NOT EXISTS idx_bills_business ON bills(business_id);
