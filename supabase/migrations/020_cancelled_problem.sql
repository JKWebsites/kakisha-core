-- Two more order statuses: cancelled and problem. Both are "dead" for the numbers:
-- they are not expected income/expenses/salary any more. Run the first line alone
-- (a new enum value cannot be used in the same transaction that adds it).
alter type public.order_status add value if not exists 'cancelled';
alter type public.order_status add value if not exists 'problem';
