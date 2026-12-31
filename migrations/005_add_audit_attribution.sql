ALTER TABLE review_queue
  ADD COLUMN IF NOT EXISTS decided_by UUID REFERENCES users(id);

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS initiated_by UUID REFERENCES users(id);