SECRET SANTA - NAME-ONLY VERSION

USER FLOW
1. Enter the exact name added by admin.
2. Proceed directly to the numbered wheel.
3. The current user's own participant record is excluded from their draw.
4. Spin once, then scratch to reveal the assigned name.
5. Refreshing in the same browser restores the saved draw.

ADMIN
Admin login and participant management remain at /admin/. Add all participants before the event. Names must be unique (case-insensitive). Do not edit participants after draws begin.

SUPABASE
Back up your database, then run supabase_setup.sql in Supabase SQL Editor. Existing participant rows and Supabase Auth users are retained. Existing is_admin() helper is required for admin statistics.

SECURITY NOTE
Name-only entry is not identity verification. Someone who knows another participant's exact name may attempt to claim it from another browser. Database constraints still enforce one draw per participant and one assignment per recipient. For stronger identity protection, add private PINs or authenticated accounts.
