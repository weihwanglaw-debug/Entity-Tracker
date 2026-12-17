INSERT INTO companies(name) VALUES
('Aster Vale Holdings Pte Ltd'), ('Birch Quay Trading Ltd'), ('Cobalt Meadow Logistics Ltd'), ('Delta Orchard Services Ltd')
ON CONFLICT DO NOTHING;
INSERT INTO categories(name) VALUES
('Accounting'), ('Assets'), ('Banker'), ('Compliance'), ('Corporate secretarial'), ('Finance'), ('HR/Admin'), ('Legal')
ON CONFLICT DO NOTHING;
