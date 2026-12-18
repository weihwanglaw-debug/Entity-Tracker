CREATE TABLE obligation_types (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(trim(name)<>''),
    category_id uuid REFERENCES categories ON DELETE RESTRICT,
    active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE document_types (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(trim(name)<>''),
    heading text NOT NULL CHECK(trim(heading)<>''), needs_expiry boolean NOT NULL DEFAULT false,
    maximum_age_days integer CHECK(maximum_age_days>0),
    active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE document_types ADD CHECK(NOT needs_expiry OR maximum_age_days IS NULL);
CREATE TABLE document_type_categories (
    document_id uuid REFERENCES document_types ON DELETE CASCADE,
    category_id uuid REFERENCES categories ON DELETE RESTRICT, PRIMARY KEY(document_id,category_id)
);
CREATE TABLE reminder_types (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(trim(name)<>''),
    description text NOT NULL DEFAULT '', overdue_days integer NOT NULL CHECK(overdue_days>0),
    escalation_days integer CHECK(escalation_days>0),
    active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE reminder_steps (
    reminder_id uuid REFERENCES reminder_types ON DELETE CASCADE,
    days_before integer CHECK(days_before>=0), repeat_days integer NOT NULL CHECK(repeat_days>0),
    PRIMARY KEY(reminder_id,days_before)
);
CREATE TABLE service_providers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(trim(name)<>''),
    kind text NOT NULL CHECK(kind IN ('Registered agent','Corporate secretary','Corporate secretary (outsourced)')),
    jurisdiction text NOT NULL CHECK(trim(jurisdiction)<>''), contact text NOT NULL DEFAULT '', email text NOT NULL DEFAULT '',
    appointed date, contract_expiry date CHECK(contract_expiry>=appointed),
    active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX obligation_name ON obligation_types(lower(trim(name)));
CREATE UNIQUE INDEX document_type_name ON document_types(lower(trim(name)));
CREATE UNIQUE INDEX reminder_name ON reminder_types(lower(trim(name)));
CREATE UNIQUE INDEX provider_name ON service_providers(lower(trim(name)),kind,lower(trim(jurisdiction)));
DO $$
BEGIN
    EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON categories,obligation_types,document_types,document_type_categories,reminder_types,reminder_steps,service_providers TO %I',current_database() || '_app');
END $$;
