-- Visa and entry fees get their own expense category.
alter type public.expense_category add value if not exists 'visa' before 'other';
