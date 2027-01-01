// What counts as a web address in a published template. Both checks are tested with these:
// webAddress() in js/templates.js and pd_address() in supabase/schema.sql.
export const ADDRESSES = ['Join HTTPS://evil.example/x', 'www.spam.example', 'notes at Spam.Com now', 'bit.ly/abc', 't.me/notes', 'coaching.in', 'me@gmail.com'];
export const NOT_ADDRESSES = ['Node.js and ASP.NET', 'Vectors.In two dimensions', 'and/or, i.e. e.g. 2.5', 'Unit 1.Introduction', 'Sr.no/Topic', 'Comm.Communication skills'];
