# Gatehouse midpoint prototype

Gatehouse demonstrates the Secure QR-based Access and Verification System for campus facilities. The project landing page introduces the concept and opens three connected views: the administration website, the responsive mobile user app, and the web-based door simulator.

## Run the demo

From this directory, run `node server.js` on Node.js 18 or newer. Open [http://localhost:4173/](http://localhost:4173/). No installation, account, or database setup is required. Open the mobile, admin, and door views in separate tabs if useful.

For a two-device demo, run `node server.js --lan` on the laptop and use the printed `/#mobile` URL on a phone connected to the same trusted Wi-Fi. Keep the door simulator at `http://localhost:4173/#door` on the laptop so the browser can request camera access. The laptop may need to allow inbound traffic on port 4173. Use sample data and close the server at the end of the demo. If the camera is unavailable, the door simulator supports **Use latest pass** or pasting a credential.

For a single-device static preview, open `index.html` or serve this directory with a static web server. An HTTPS static host enables browser camera permissions where supported. Static mode saves demo data in browser storage, so a separate phone and laptop need the Node server to share records.

## Midpoint demo order

| View | Demonstrate | Expected result |
| --- | --- | --- |
| Mobile + admin | Sign out in **Profile**, submit a sample registration with an `@example.test` email, then review it in **Admin web → Registrations**. | Pending changes to Active or Rejected. An approved account can enter the sample app. |
| Admin | Grant the approved account **Campus Library** in **Accounts & access**. | The account can see its facility permission and book available Library rooms. |
| Mobile | Sign in as the approved sample account or use seeded Alex Morgan. Enable demo biometrics in **Profile** if needed. Reserve **Atlas Study Room → Current demo slot**. | The mobile booking and admin reservation list show Confirmed. |
| Mobile + door | Select **Library East** in **Pass**, simulate biometric success, and scan or use the latest pass at the matching entrance. | A QR with a 30-second countdown is displayed. The door approves entry, unlocks for 5 seconds, and relocks. |
| Door + admin | Scan the same code again and switch to **Access activity → Replay**. | The second scan is denied and recorded as replay. |
| Mobile + door | Cancel the booking, generate a fresh Atlas pass, and scan. Then try an expired pass or select the timeout scenario. | Denial reasons appear on the door and in the relevant mobile history. The simulated timeout takes 3 seconds by default. |

For the quickest run, use the seeded Alex Morgan mobile session and start by reserving Atlas. Library North requires a facility permission but no booking. An entrance mismatch can be demonstrated by generating a pass for one entrance and pasting its value at another. Alternate biometric outcomes, an unreadable QR, and a mismatched response can be selected directly. Use **Admin web → Reset sample data** before a fresh presentation.

## What is ready to show

- Mobile sample account selection, registration status, facility permissions, device toggle, room availability and booking cancellation, simulated biometric outcomes, real QR rendering, expiry countdown, and per-account entry history with denial reasons.
- Admin sample session, application review, suspend and reactivate controls, grant and revoke permissions, entrance open and close control, booking list, activity filters, and configurable demo timing.
- Door camera decoding and manual scan flow, entrance-bound demo decisions, timeout and mismatched-response scenarios, single-use checks, temporary unlock and automatic relock, and access events shared with the other views.

Registration and role switching use sample identities. The QR encodes an opaque demo reference. Native biometric integration, ECDSA-signed credentials and authenticated backend responses, production authentication, durable storage and a real lock are outside this midpoint implementation. These limitations should stay visible when reporting implemented scope under presentation item 2b.

## Prototype design

The mobile view, admin console, and door simulator share a single set of web assets and sample access rules. In LAN mode the browser calls the local Node service, which holds the shared data in memory. Restarting it resets the records. In static mode the same model runs in the browser. The final requirements specify a native mobile app, an application backend, and database integration as later work.

Requirement references are the supplied Project Requirement Document, specifically §2.3 modules M1–M8, §2.4 user classes, and §6 demonstration setup. The Week 2 checklist informed the project landing page. The site uses an AI-generated campus entry concept image. QR encoding uses qrcode-generator 1.4.4 (MIT), and camera decoding uses jsQR 1.4.0 (Apache-2.0). License notices ship in `vendor/`.
