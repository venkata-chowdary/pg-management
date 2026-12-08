# WhatsApp demo screenshots: image prompts

Paste the **Shared style block** first in every chat, then one **Screen** prompt at a time.
Tip: in one GPT or Gemini chat, say "use the same style for every image I send next" so the look stays the same across all five.

All message text below is exactly what the system really sends (taken from the n8n reminder workflow and the database functions). Names and numbers are fake.

## Shared style block

```
Generate a realistic phone screenshot of a WhatsApp chat on an Android phone, portrait, 1080x2340, light mode.
Look: standard WhatsApp light theme, beige chat wallpaper with the faint doodle pattern, green top bar is NOT used; use the current WhatsApp style with a white top bar, back arrow, round profile photo, contact name, and video/call/menu icons on the right.
Status bar at the top: time 10:12, wifi, signal and battery icons. Bottom: the WhatsApp message input bar with emoji, attach, camera and mic icons.
Messages from the business are white bubbles on the left with a small tail; messages from the tenant are light green bubbles on the right. Each bubble has a small time and (for green ones) blue double ticks.
Add a small centered date chip such as "Today" above the first message.
Text must be sharp, perfectly spelled and exactly as I give it, including the ₹ symbol and line breaks. No extra text, no watermarks, no logos other than the plain WhatsApp UI. Realistic, not a mockup frame, no phone bezel, just the screen.
```

Contact for screens 1 to 7: **Shanti PG** (profile photo: a simple green house icon on white), shown with "online" under the name.
Contact for screen 8: **PG Rent Alerts** (profile photo: a simple green rupee-in-circle icon).

## Screen 1: Reminder, due tomorrow

```
[Shared style block]
Chat with "Shanti PG". Date chip: "Today". One white incoming bubble at 9:00 am with this exact text:

Hi Neha, a gentle reminder from Shanti PG: your rent of ₹8,000 is due tomorrow (5 Jan 2027) for 5 Jan 2027 to 4 Feb 2027.

Once paid, please send a screenshot of the payment here.
```

## Screen 2: Reminder, due today

```
[Shared style block]
Chat with "Shanti PG". Date chip: "Today". One white incoming bubble at 9:00 am with this exact text:

Hi Neha, your rent of ₹8,000 at Shanti PG is due today (5 Jan 2027) for 5 Jan 2027 to 4 Feb 2027.

Once paid, please send a screenshot of the payment here.
```

## Screen 3: Reminder, overdue

```
[Shared style block]
Chat with "Shanti PG". Date chip: "Today". One white incoming bubble at 9:00 am with this exact text:

Hi Neha, your rent of ₹8,000 at Shanti PG was due on 5 Jan 2027 (2 days ago). Please pay at the earliest.

Once paid, please send a screenshot of the payment here.
```

## Screen 4: Tenant pays, payment confirmed

```
[Shared style block]
Chat with "Shanti PG". Date chip: "Today". Conversation, top to bottom:
1. Green outgoing bubble, 9:14 am, with a UPI payment-success screenshot thumbnail (₹8,000, green tick). Blue double ticks.
2. White incoming bubble, 9:16 am, exact text: "Thank you Neha, your payment of ₹8,000 is confirmed."
```

## Screen 5: Owner overdue alert (to the hostel owner, not the tenant)

```
[Shared style block]
Chat with "PG Rent Alerts". Date chip: "Today". One white incoming bubble at 10:00 am with this exact text:

PG Rent: 3 tenants are overdue (₹21,500). Open the dashboard to see who.
```

## Demo order for the owner

1 to 3 show the automatic reminders getting firmer day by day. 4 shows the tenant paying and getting confirmed, with no work for the owner. 5 is the only message the owner receives.
