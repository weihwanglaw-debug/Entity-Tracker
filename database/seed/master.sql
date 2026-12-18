INSERT INTO obligation_types(name,category_id)
SELECT t.title,c.id FROM (VALUES
 ('Annual return','Corporate secretarial'),('AGM / EGM','Corporate secretarial'),('Tax return','Finance'),
 ('ESR','Compliance'),('ESN','Compliance'),('GST filing','Finance'),('Annual fee renewal','Finance'),
 ('Licences renewal','Compliance'),('Beneficial ownership compliance','Compliance')
) t(title,category) LEFT JOIN categories c ON c.name=t.category AND c.active ON CONFLICT DO NOTHING;

WITH types(name,category,expiry,age) AS (VALUES
    ('M&A','Corporate secretarial',false,NULL),('Registers','Corporate secretarial',false,NULL),
    ('Board resolutions','Corporate secretarial',false,NULL),('Annual return','Corporate secretarial',false,NULL),
    ('AGM minutes','Corporate secretarial',false,NULL),('Certificate of Incumbency','Corporate secretarial',false,90),
    ('Certificate of Incorporation','Corporate secretarial',false,NULL),('Contracts','Legal',true,NULL),
    ('Agreements','Legal',true,NULL),('Audited financial statement','Finance',false,NULL),
    ('Tax returns','Finance',false,NULL),('GST filing','Finance',false,NULL),('Employment contracts','HR/Admin',false,NULL),
    ('Lease','HR/Admin',true,NULL),('Title deeds','Assets',false,NULL),('Properties','Assets',false,NULL),
    ('Investment','Assets',false,NULL)
), inserted AS (
    INSERT INTO document_types(name,needs_expiry,maximum_age_days)
    SELECT name,expiry,age FROM types ON CONFLICT DO NOTHING RETURNING id,name
)
INSERT INTO document_type_categories SELECT i.id,c.id FROM inserted i
JOIN types t ON t.name=i.name JOIN categories c ON c.name=t.category AND c.active;
WITH inserted AS (
    INSERT INTO reminder_types(name,overdue_days,escalation_days) VALUES
    ('Standard yearly filing',1,3),('Long lead renewal',1,5),('Monthly routine',1,NULL),('Frequent reminders',1,2)
    ON CONFLICT DO NOTHING RETURNING id,name
)
INSERT INTO reminder_steps SELECT i.id,s.days,s.interval_days FROM inserted i JOIN (VALUES
    ('Standard yearly filing',60,14),('Standard yearly filing',14,3),('Standard yearly filing',3,1),
    ('Long lead renewal',120,30),('Long lead renewal',30,7),('Monthly routine',5,1),
    ('Frequent reminders',90,7),('Frequent reminders',14,1)
) s(name,days,interval_days) ON i.name=s.name;
INSERT INTO service_providers(name,kind,jurisdiction,contact,email,appointed,contract_expiry) VALUES
('Willow Cape Agency','Registered agent','BVI','Rae Hill','rae@example.test',current_date-305,current_date+60),
('Indigo Grove Services','Corporate secretary (outsourced)','Singapore','Lee Park','lee@example.test',current_date-90,current_date+275)
ON CONFLICT DO NOTHING;
