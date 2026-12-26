# المراجعة النهائية – 26 ديسمبر 2026

النسخة: 73ce5f7، بصمة الملفات المبنية `c41c72ace6336acd`. بعد اختبارات المتصفح تغيّر فقط ما يفتحه start.bat في المتصفح (server/index.ts)، ثم أُعيدت مجموعات الخادم accounts وadmin وsecurity وhost وbuttons كلها.

## الخلاصة

- التجربة على هذا الحاسوب: جاهزة. **النشر للعموم: غير جاهز.**
- لم يُجرَّب: شخص حقيقي يكمل الفحص، وهاتف حقيقي، وخادم استضافة حقيقي. لم يراجع مختص بصريات الاختبارات.

## الكاميرا الحقيقية في Edge (قاعدة مؤقتة، لم تُحفظ صورة)

```
5.5s wrong number 1234567 message: 1 camera asked: 0 accounts: 0
5.9s wrong number abc12345678 message: 1 camera asked: 0 accounts: 0
6.2s wrong number 00000000 message: 1 camera asked: 0 accounts: 0
9.1s REAL CAMERA built-in camera | 1280x720 30fps live accounts: 1
45.6s step الاقتراب من الكاميرا | watching | الفحص الذكي الشامل 1 العين اليمنى 2 العين اليسرى 3 العينان معاً 4 التحليل والتقرير لا أرى وجهك. اجعله في وسط الصورة. العين اليسرى الصور: 0 العين 
85.0s camera after the end: ended
85.0s REPORT {"seconds":72,"camera":"1280 × 720","steps":[],"photos":0,"face":false}
86.0s SAVED kept exams in database: 1 files: [object Object]
86.9s PDF %PDF- 263 KB Smart-Vision-AI-2026-12-26-ar.pdf
88.0s DELETED message: حُذف حسابك وكل بياناته. accounts: 0
```

لم يجد الموقع وجهاً في الصورة. لم تُفتح الصورة، فلا يُعرف هل كان أحد أمام الكاميرا. هذا يثبت عمل الكاميرا والحفظ وPDF والحذف، ولا يثبت التعرف على وجه حقيقي.

## وجه بشري مصوَّر بدل الكاميرا

عُرضت على الموقع صورة ثابتة لوجه بشري من مسافتين. في المرتين تعرّف على الوجه، وقبل خطوتي الاقتراب والنظر إلى الكاميرا، والتقط 3 صور للعين اليمنى. ولأن الصورة لا تتحرك لم يقبل «انظر إلى أقصى اليمين»، وطلب الإعادة. هذا ليس بديلاً عن شخص حقيقي يكمل الفحص.

## حزمة النشر

- شُغّلت وحدها خلف خادم https على Windows، بعرض هاتف، مع محاولات اختراق: المجموعة `host` أدناه.
- لم يُجرَّب ملف التثبيت على Ubuntu حقيقي.
- فشل اختبار M2 في مجموعة admin مرة تحت الحمل، ولم يُسجَّل رمز الرد فلا يُجزم بالسبب. المرجَّح أن الاختبار لم ينتظر بدء الخادم. صار ينتظره، فنجحت المجموعة كاملة تحت الحمل نفسه.

## الموانع القانونية وشروط Gemini

- [قانون 2017-020](https://www.apd.mr/fr/wp-content/uploads/2023/10/Loi-2017-020-sur-la-protection-des-donnees-a-caractere-personnel.pdf): المادة 15، تشترط أساساً مثل موافقة الشخص للبيانات الصحية. المادة 37، ترخيص مسبق للبيانات البيومترية. المادة 39، شهران قابلان للتجديد مرة، والسكوت رفض.
- [التصريح](https://www.apd.mr/fr/formalites-prealables/regime-de-declaration/): أي معالجة أخرى غير معفاة تُصرَّح، ولا تبدأ قبل استلام الوصل. [الترخيص](https://www.apd.mr/fr/formalites-prealables/regime-de-lautorisation/)، [الاستمارات](https://www.apd.mr/fr/formulaires-pour-les-formalites-prealabes/)، ومنها استمارة النقل إلى الخارج.
- هل تُعد صور الوجه والعينين هنا بيانات بيومترية؟ السؤال للسلطة أو لمحامٍ.
- [شروط Gemini API](https://aistudio.google.com/docs/terms) (23 مارس 2026): لا نصيحة طبية ولا ممارسة سريرية، ولا مستخدمون دون 18 سنة، والاستعمال مهني لا استهلاكي، ولا بيانات شخصية في الاستعمال المجاني.

## نتائج الاختبارات (الكاميرا هنا افتراضية والوجه مرسوم)

- logic: 83 من 83
- account: 8 من 8
- accounts: 25 من 25
- acuity: 5 من 5
- admin: 35 من 35
- assistant: 16 من 16
- buttons: 15 من 15
- color: 3 من 3
- compare: 2 من 2
- details: 17 من 17
- examfull: 19 من 19
- examphone: 4 من 4
- examstart: 5 من 5
- examstill: 3 من 3
- files: 7 من 7
- fresh: 5 من 5
- host: 27 من 27
- other: 3 من 3
- pages: 10 من 10
- panel: 21 من 21
- privacy: 14 من 14
- rx: 8 من 8
- security: 45 من 45
- sizes: 13 من 13
- words: 10 من 10

### account

- ✔ account: name, number, age and sex are asked, no e-mail, password or code
- ✔ account: it stays after a reload, shows the own checks and fits a phone
- ✔ account: who comes back does not type anything again
- ✔ account: for another person the page is empty
- ✔ account: another person at the same phone, even with the same number, gets an own empty account
- ✔ account: the person deletes the own photos
- ✔ account: the person deletes the whole account; the other one stays
- ✔ no console errors

### accounts

- ✔ A0  the encrypted database and its key are made once, and never replaced
- ✔ A1  an account can be made without any mail account or paid service
- ✔ A1b  also when the browser takes the IPv6 way to this computer
- ✔ A2  every field is needed and must be right; nothing is made otherwise  | name,name,name,name,name,phone,phone,phone,phone,phone,age,age,age,sex,sex
- ✔ A3  the details with the agreement make the account at once; the cookie is out of reach of scripts and other sites  | sv_user=***; Path=/; HttpOnly; SameSite=Strict
- ✔ A4  typing the same name and number elsewhere opens a new empty account, never the first one
- ✔ A6  the same person in the same browser keeps the account, with the corrected age
- ✔ A5  the ways with e-mail, password and code are gone
- ✔ B1  another website cannot make an account
- ✔ B2  the flood limit of the site stops a program that makes many accounts  | 22 accounts, 200,200,200,200,200,200,200,200,200,200,200,200,200,200,200,200,200,200,200,200,200
- ✔ B3  behind a public address it is closed, also with a private address in the header
- ✔ C1  without an account the check cannot even load what it needs (path tricks included)  | 11 attempts
- ✔ C2  an account, but without a fresh agreement: refused
- ✔ C3  refusing, saying nothing, or agreeing to another text is no agreement
- ✔ C4  without the agreement not even an account is made
- ✔ C5  after the agreement the check can start; the browser does not store the model  | 3758596 bytes, private, no-store
- ✔ C6  the check is saved in the account that agreed
- ✔ D1  an account opens nothing of the panel, and the site hands out no saved picture  | 401,401,401,401,404,404,404,404
- ✔ D2  deleting needs the browser that holds the account, and reaches no other account  | 401,400,200
- ✔ D3  the photos are deleted with the reports that contain them; the written results stay
- ✔ D4  the account is deleted with everything; the cookie is worthless
- ✔ D5  letting go of the account makes the cookie worthless; the file stays for the owner
- ✔ D6  when the owner deletes an account, its browser loses it at once
- ✔ E1  the plain address of the computer does not answer; a phone comes through the phone mode only  | closed
- ✔ E2  neither the database file nor the window of the site shows a name, a number or the key

### acuity

- ✔ acuity desktop: arrows on screen
- ✔ acuity desktop: simulated observer at 0.3  | Œil droit: 5/10 · Œil gauche: 5/10 (38 answers)
- ✔ acuity phone: arrows on screen
- ✔ acuity phone: simulated observer at 0  | Œil droit: 10/10 · Œil gauche: 10/10 (30 answers)
- ✔ no console errors

### admin

- ✔ K1  without set-up nothing can be saved, and no panel is open  | 404
- ✔ K2  a short or mistyped password sets nothing up
- ✔ K3  set-up works and never prints the password or the key  | Choose a password for the panel (10 characters or more, Latin letters and digits
- ✔ L1  the panel cannot be reached from the network, not even in phone mode  | ECONNREFUSED
- ✔ L2  without the owner's password every address of the panel is closed, also for someone with an account on the site  | 52 attempts
- ✔ L3  the public site has no way to the panel or to the database
- ✔ L4  another website, the public site itself and a foreign Host are refused  | 403,403,403,421
- ✔ L5  the right password opens; the cookie is out of reach of scripts and other sites  | sv_admin=***; Path=/; HttpOnly; SameSite=Strict
- ✔ M0  no agreement, a made-up one, that of another person, or no account: nothing is saved  | 400,400,403,403,401
- ✔ M1  anything not as expected is refused  | HTML as photo 400, PDF with a script 400, PDF with a hidden script name 400, PDF with an extra part 400, PDF whose picture is none 400, not a PDF 400, wron
- ✔ M2  another website cannot save anything  | 403
- ✔ M3  a check with consent is saved; the answer tells nothing else
- ✔ M4  one agreement is good for one check only
- ✔ M5  each account has one file with a history; another account with the same phone has its own  | 1,2,1
- ✔ M6  search by part of the name (however it is typed) and by phone
- ✔ M7  the file holds the number, results, photos and report
- ✔ M8  photo and report come back exactly as they were sent, never stored by the browser  | attachment; filename="Smart-Vision-AI-2026-12-25-pdf.pdf"
- ✔ M9  the database file shows no name, phone, e-mail, result, photo or report  | 1007616 bytes
- ✔ M10  a photo cannot be opened without signing in, even with its address
- ✔ N1  the person takes the check back: it is gone; nobody else can do that
- ✔ N1b  the photos of one check are deleted with the report that contains them; the written results stay
- ✔ N2  one check is deleted, the rest of the file stays
- ✔ N3  the whole person is deleted with everything
- ✔ N4  nothing of it stays in the database file: the freed places are overwritten  | rows 0,0,0,0,0, freed 230, empty 229
- ✔ O1  the mail password is stored encrypted and never sent back
- ✔ O2  one message arrives, without name, phone, e-mail, result or attachment
- ✔ O3  the stored password is not kept for another mail server
- ✔ O4  a mail server that is down does not disturb the saving, and the panel shows it  | ESOCKET
- ✔ R1  the password changes only with the old one
- ✔ R2  after signing out the old cookie is worthless
- ✔ R3  guessing is stopped after five wrong words  | 401,401,401,401,429,429,429,429
- ✔ R4  the window of the site shows no name, password or key  | E-mail not sent: ESOCKET
- ✔ R5  a stolen database without the key opens nothing; the site itself still works  | Saved checks are off: DATA_KEY in .env is not the key of data/records.db
- ✔ R6  a forgotten password can be replaced on this computer without losing the data
- ✔ R7  a lost key is reported and never replaced silently

### assistant

- ✔ local answer: ما هو الاستجماتيزم؟  | الاستجماتيزم يعني أن انحناء القرنية أو العدسة ليس متساوياً ف
- ✔ local answer: ما الفرق بين قصر النظر وطول النظر  | قصر النظر: ترى القريب بوضوح والبعيد ضبابياً، لأن الصورة تتكو
- ✔ local answer: اشرح OD -2.25 (-0.75) 90°  | العين اليمنى (OD)  • ⁦SPH −2.25⁩: عدسة سالبة، تُستعمل لتصحيح
- ✔ local answer: ما عاصمة فرنسا؟  | لا أملك إجابة جاهزة عن هذا السؤال. جرّب صياغة أخرى، أو اسأل 
- ✔ local answer: فقدت البصر فجأة في عيني  | قد تكون هذه حالة عاجلة  ما وصفته يحتاج إلى فحص فوري. توجّه ا
- ✔ local answer: ما معنى ADD  | ADD (الإضافة) قوة موجبة تُضاف إلى قيمة البعد لتسهيل القراءة.
- ✔ ordinary question is not marked urgent
- ✔ local answer: C'est quoi l'axe ?
- ✔ local answer: J'ai perdu la vue d'un coup
- ✔ local answer: Quand consulter ?
- ✔ assistant: refused consent sends nothing and still answers
- ✔ AI answer path (stand-in service)
- ✔ AI prescription path (stand-in service)  | -3.00,-1.00,10,,-2.50,,,
- ✔ server: no key 503, foreign site 403, bad image 400
- ✔ server: private files not served
- ✔ no console errors

### buttons

- ✔ login: the eye shows and hides the word
- ✔ login: a wrong word is refused with a message
- ✔ people: next and previous page
- ✔ people: a click anywhere on the row opens the file
- ✔ person: the history switches between the checks
- ✔ person: each of the three photos opens large and closes
- ✔ person: every download button gives exactly the saved file  | true,true,true,true
- ✔ person: the report opens in its own tab
- ✔ person: back to the list
- ✔ the look: dark, light, as the device  | true,false,false
- ✔ settings: the test message is sent, only after saving
- ✔ settings: a mail server that does not answer is shown as an error
- ✔ settings: a short, mistyped or unproven new word is refused
- ✔ settings: after the change only the new word opens
- ✔ no errors in the panel

### color

- ✔ colour test: all read  | 8/8 إجابات صحيحة
- ✔ colour test: none read  | 0/8 إجابات صحيحة
- ✔ no console errors

### compare

- ✔ comparison  | −0.50|0.00|5°|Non comparable|−0.50|Non comparable|Non comparable|Non comparable
- ✔ no console errors

### details

- ✔ the details come first, the camera is not asked yet
- ✔ empty form: four fields and the agreement named, focus on the first, no start
- ✔ the back button returns to the home page
- ✔ WhatsApp number "12" is not accepted
- ✔ WhatsApp number "" is not accepted
- ✔ camera refused: explained on the same page, and nothing has to be typed again
- ✔ and it can be tried again
- ✔ no sideways scroll  | 0
- ✔ the details come first, the camera is not asked yet
- ✔ empty form: four fields and the agreement named, focus on the first, no start
- ✔ the back button returns to the home page
- ✔ WhatsApp number "12" is not accepted
- ✔ WhatsApp number "" is not accepted
- ✔ camera refused: explained on the same page, and nothing has to be typed again
- ✔ and it can be tried again
- ✔ no sideways scroll  | 0
- ✔ no console errors

### examfull

- ✔ menus step aside; only the right eye has photos so far
- ✔ one button: every part ran by itself, in order  | right,left,both,report
- ✔ each eye got every test this screen can show, then both eyes together  | r-acuity,r-acuity,r-near,r-near,r-contrast,r-astig,r-amsler,l-acuity,l-acuity,l-near,l-near,l-contrast,l-astig,l-amsler,both-
- ✔ no question, no complaint and no consent in the record
- ✔ camera: movements per eye; what was not seen is recorded after two tries  | [["r","closer","seen"],["r","center","seen"],["r","right","seen"],["r","left","seen"],["r","up","seen"],["r","down","skipp
- ✔ both eyes: following, natural and asked blinking, head
- ✔ visible parts measured for each eye (drawn picture)  | {"r":{"iris":34,"white":{"share":22,"red":1.4},"pupil":38},"l":{"iris":34,"white":{"share":21,"red":0.9},"pupil":69}}
- ✔ photos of each eye, close-ups of white and iris included  | r-center 73px; l-center 73px; r-up 72px; l-up 72px; r-right 74px; l-right 73px; r-left 73px; l-left 74px; r-closed 72px; l-closed 73px; r-
- ✔ without the AI nothing is sent
- ✔ the report has no technical words
- ✔ the report opens with the person's details  | بيانات المستخدم الاسم الكامل ⁨مستخدم تجريبي⁩ رقم الهاتف (واتساب) ⁦+22222000000⁩ العمر ⁦34⁩ سنة الجنس ذكر تاريخ الفحص 26 دجمبر 2026 في 5:56 م
- ✔ computer without a share sheet: no share button
- ✔ computer: WhatsApp opens and the file is downloaded to be attached
- ✔ the file can be opened again
- ✔ PDF ar: real file with its pages inside, nothing sent  | 1239 KB, 6 pages
- ✔ PDF fr: real file with its pages inside, nothing sent  | 1280 KB, 5 pages
- ✔ report and photos stay after a reload
- ✔ deleting removes the report and the photos
- ✔ no console errors

### examphone

- ✔ a phone does not offer the far test, and the report says so
- ✔ the check sends nothing, although the external service is on
- ✔ phone: share, WhatsApp and e-mail hand over the PDF file itself  | [["Smart-Vision-AI-2026-12-26-ar.pdf","application/pdf",1025847,"%PDF-",false],["Smart-Vision-AI-2026-12-26-ar.pdf","application/pd
- ✔ no console errors

### examstart

- ✔ ar: the right eye starts at once after the agreement, without any question  | first step after 12 s (sound eight times faster)
- ✔ ar: provider never named, microphone never asked
- ✔ fr: the right eye starts at once after the agreement, without any question  | first step after 5 s (sound eight times faster)
- ✔ fr: provider never named, microphone never asked
- ✔ no console errors

### examstill

- ✔ no movement: two tries, then recorded as not verified, and no photo claims it  | [{"id":"closer","status":"seen","tries":1,"lastHint":null,"eye":"r"},{"id":"center","status":"seen","tries":1,"lastHi
- ✔ without consent the examiner service is never called
- ✔ no console errors

### files

- ✔ plain PDF: photos inside carry no camera data or place, and the file name does not name the person  | Smart-Vision-AI-2026-12-26-ar.pdf
- ✔ computer: with a password, both the download and the file for WhatsApp are protected
- ✔ the WhatsApp link itself holds no name and no result  | https://wa.me/?text=تقرير فحص بصري أولي من Smart Vision AI. الملف مرفق.
- ✔ deleting the session leaves the downloaded files untouched
- ✔ closing the tab leaves them untouched too  | 3 files
- ✔ phone: with a password, share, WhatsApp and e-mail hand over only the protected file
- ✔ no console errors

### fresh

- ✔ the current version is not reloaded
- ✔ nothing is reloaded while details are being typed
- ✔ an old tab opens the new version by itself
- ✔ the page is never stored by the browser; a removed part reloads the site
- ✔ no console errors

### host

- ✔ P1  the package has no secret, no data, no tests and no backup  | 834 entries
- ✔ P2  without name, https server, database or contact it refuses to start and says what is missing
- ✔ P3  without a password for the panel it does not start either
- ✔ P4  the password is set with the tool of the package
- ✔ S1  the program answers this computer only; from outside only the https server is reachable
- ✔ S2  first stage: the check and the outside AI are closed, even with a key present  | {"ai":false,"accounts":false,"hosted":true,"contact":"+222 00 00 00 00","days":365}
- ✔ S3  nobody gets in anyway, also not with a private address  | 503,503,401,503
- ✔ S4  it answers to its own name only, and tells browsers to use https  | 421,421,200
- ✔ D1  checks older than a year are deleted by themselves, newer ones stay
- ✔ D2  a daily copy is made, can be opened with the key, and shows nothing without it  | records-2026-12-26.db
- ✔ D3  copies older than a week go, so that a deletion reaches them too
- ✔ C1  the cookie travels over https only, out of reach of scripts and other sites  | sv_user=***; Path=/; HttpOnly; Secure; SameSite=Strict
- ✔ C2  forms of other websites, and of a page without https, are refused (CSRF)  | 403,403,403
- ✔ F1  one account cannot fill the disk, whatever addresses it uses  | 200,200,200,200,200,200,429,429,429
- ✔ F2  a flood from one visitor is stopped, also with a forged address in front  | 200,200,200,200,200,200,200,200,200,200,200,200,200,200,200,429,429,429,429,429,429,429
- ✔ F3  the countless IPv6 addresses of one home count as one visitor  | 15
- ✔ F4  meanwhile another visitor is served as usual
- ✔ A1  another account finds no way to pictures, people, database, copies or settings
- ✔ A2  the panel is closed to accounts of the site and to the public name  | 401,421
- ✔ W1  the agreement names the contact and the time limit
- ✔ W2  camera and check run through https on a phone-sized screen
- ✔ W3  the check is saved in the database of the host
- ✔ W4  the report is downloaded  | 284 KB
- ✔ W5  the account is deleted, with the message
- ✔ W6  the other pages work, no error in any page
- ✔ W7  first stage: the page says plainly that the check is not open yet
- ✔ Z1  the log of the host shows no name, number or key  | (node:3588) ExperimentalWarning: SQLite is an experimental feature and might change at any time

### other

- ✔ astigmatism  | Œil droit: Lignes identiques · Œil gauche: Lignes inégales (3 – 9)
- ✔ amsler
- ✔ no console errors

### pages

- ✔ developer credit on every page, ar  | 4
- ✔ pages ar desktop: direction, title, no sideways scroll
- ✔ developer credit on every page, ar  | 4
- ✔ pages ar phone: direction, title, no sideways scroll
- ✔ developer credit on every page, fr  | 4
- ✔ pages fr desktop: direction, title, no sideways scroll
- ✔ developer credit on every page, fr  | 4
- ✔ pages fr phone: direction, title, no sideways scroll
- ✔ language switch
- ✔ no console errors

### panel

- ✔ panel: the page with the details comes first, the agreement unticked, the camera off
- ✔ panel: with nothing filled in everything missing is named and nothing starts
- ✔ panel: without the agreement: explained, no account, no camera, nothing saved
- ✔ panel: the details typed once are in the account
- ✔ panel: after the agreement the check runs and is saved by itself
- ✔ panel: the database file holds no readable name, number or photo
- ✔ panel: only the owner's password opens it, not that of a visitor
- ✔ panel: the figures are the real ones
- ✔ panel: search finds the person by name and WhatsApp number
- ✔ panel: the account shows its details, the results and the history
- ✔ panel: face, right eye and left eye are byte for byte those of the camera; the report is a PDF  | true,true,true Smart-Vision-AI-2026-12-26-pdf.pdf 1055439
- ✔ panel: a deletion can be called off
- ✔ panel: the photos and the report of one check are deleted, the results stay
- ✔ panel: one check is deleted, the other stays
- ✔ panel: the account is deleted with everything
- ✔ panel: its browser loses the account at once, and the tab forgets the report
- ✔ panel: settings are kept
- ✔ panel: fits a narrow window
- ✔ panel: signing out closes it
- ✔ panel: no errors in the page
- ✔ no console errors

### privacy

- ✔ data that an older version left for good is moved out
- ✔ camera and microphone untouched before the start
- ✔ the form refuses a name with code in it
- ✔ during the check: one video track, no sound, no recorder  | video live true
- ✔ page hidden: no picture is taken; page back: the check goes on  | video live false
- ✔ the camera is off as soon as the check ends  | video ended true
- ✔ even a stored report with code in the name shows it as plain text
- ✔ nothing about the person is kept for good  | sv.lang
- ✔ another tab cannot open the report
- ✔ the protected PDF holds no readable picture  | 272 KB
- ✔ deleting leaves nothing: storage, file address, back button
- ✔ leaving the check with the back button turns the camera off and shows the home page  | video ended true
- ✔ no rule of the security policy is broken by the site itself
- ✔ no console errors

### rx

- ✔ OCR fr  | -2.25 -0.75 90 +2.00 -1.50 -0.50 85 +2.00 (2631 ms)
- ✔ OCR table  | -2.00 -1.25 180 +1.50 -1.75 -0.75 175 +1.50 (1217 ms)
- ✔ OCR photo  | +1.25 -0.50 100 +2.25 +1.50 -0.75 80 +2.25 (1118 ms)
- ✔ OCR other  |         (1552 ms)
- ✔ photo stays on the device
- ✔ bad step refused
- ✔ manual correction explained
- ✔ no console errors

### security

- ✔ A1  the site itself can use the assistant  | 200
- ✔ A2  another website is refused (CSRF)  | 403
- ✔ A3  another program of this computer is refused  | 403
- ✔ A4  a sandboxed page (Origin: null) is refused cleanly  | 403
- ✔ A5  a script without an origin is refused  | 403
- ✔ A6  a foreign Host is refused (DNS rebinding)  | 421
- ✔ A7  the pages too are refused under a foreign Host  | 421
- ✔ A8  only JSON is read (no simple cross-site form)  | 415
- ✔ A9  /api/examiner: not used by the site, so closed  | 404, 0 calls to the AI
- ✔ A9  /api/eyes: not used by the site, so closed  | 404, 0 calls to the AI
- ✔ A9  /api/speak: not used by the site, so closed  | 404, 0 calls to the AI
- ✔ B1  a real photo is accepted  | 200
- ✔ B0  without the consent the server itself sends nothing on  | 400 400
- ✔ B2  files that only claim to be a photo are refused before the AI  | HTML named image 400, SVG with a script 400, program 400, PDF 400, ZIP 400
- ✔ B3  a file that is too large is refused  | 413
- ✔ B4  broken or hostile JSON never gives a server fault  | 400,400,400,400,400,400,400,400
- ✔ C1  private files cannot be read (16 path tricks)
- ✔ C2  no server name or version in the answers
- ✔ C3  protection headers  | default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob:; co
- ✔ C4  answers of the API are never stored  | no-store
- ✔ C5  other methods are refused  | PUT,404 DELETE,404 PATCH,404 TRACE,404
- ✔ C6  nothing from the address is written into a page (reflected XSS)
- ✔ D1  a flood of questions is stopped  | 15 accepted of 45
- ✔ D2  the site still opens during a flood
- ✔ D3  refused requests of a stranger do not use up the visitors' share  | 200
- ✔ D4  a connection that never finishes its request is closed (slowloris)  | 12 s
- ✔ E1  no key and no source map in the published files  | 21 files
- ✔ E2  the key never appears in the server's own window
- ✔ F1  https with a trusted certificate opens without a warning, and stays on https  | {"status":200,"hsts":"max-age=31536000","ok":true,"tls":"TLSv1.3"}
- ✔ F2  the certificate is not valid for another name  | ERR_TLS_CERT_ALTNAME_INVALID
- ✔ F3  old, weak encryption is refused  | EPROTO
- ✔ F6  a connection that never starts its encryption is closed  | 10012 ms
- ✔ F4  the window shows the name, not the bare address
- ✔ F5  a certificate for another name is explained at the start  | The certificate in .env cannot be used: the certificate is for another name
- ✔ G1  the same, a malformed or a refused key changes nothing
- ✔ G2  a working new key is stored, the rest of the file stays, and it is never printed
- ✔ I1  terms refused, wrong name, wrong token or a public address: stops and stores nothing  | Stopped: the terms were not accepted. / This is not a DuckDNS name. / DuckDNS refused. Check the name and 
- ✔ I2  the certificate is issued with a text record only; the name gets the private address  |   https://svtest.duckdns.org:5181
- ✔ I3  the token is never printed
- ✔ I4  nothing to renew: nobody is contacted
- ✔ I5  a new address of this computer is passed on, without a new certificate
- ✔ I6  the site opens under that name with this certificate  | {"status":200,"ok":true}
- ✔ I7  a certificate near its end is renewed by itself  | Trusted certificate ready, valid until 2027-03-26. It is renewed by itself.
- ✔ I8  only devices of the private network may connect
- ✔ H1  no copy beside the project can be reached from the site  | 22 copies, 132 attempts

### sizes

- ✔ sizes dpr 1, 0.4 m  | 4 sizes down to logMAR 0.7; size error ≤ 0.39 px, off the pixel grid ≤ 0.00 px, arm error ≤ 0.43 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 1, 1 m  | 8 sizes down to logMAR 0.3; size error ≤ 0.49 px, off the pixel grid ≤ 0.00 px, arm error ≤ 0.44 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 1, 2 m  | 11 sizes down to logMAR 0; size error ≤ 0.41 px, off the pixel grid ≤ 0.00 px, arm error ≤ 0.45 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 1, 3 m  | 11 sizes down to logMAR 0; size error ≤ 0.49 px, off the pixel grid ≤ 0.00 px, arm error ≤ 0.42 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 1.25, 0.4 m  | 5 sizes down to logMAR 0.6; size error ≤ 0.49 px, off the pixel grid ≤ 0.02 px, arm error ≤ 0.45 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 1.25, 1 m  | 9 sizes down to logMAR 0.2; size error ≤ 0.38 px, off the pixel grid ≤ 0.02 px, arm error ≤ 0.46 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 1.25, 2 m  | 11 sizes down to logMAR 0; size error ≤ 0.44 px, off the pixel grid ≤ 0.02 px, arm error ≤ 0.49 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 1.25, 3 m  | 11 sizes down to logMAR 0; size error ≤ 0.45 px, off the pixel grid ≤ 0.02 px, arm error ≤ 0.40 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 3, 0.4 m  | 10 sizes down to logMAR 0.1; size error ≤ 0.38 px, off the pixel grid ≤ 0.03 px, arm error ≤ 0.44 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 3, 1 m  | 11 sizes down to logMAR 0; size error ≤ 0.53 px, off the pixel grid ≤ 0.03 px, arm error ≤ 0.50 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 3, 2 m  | 11 sizes down to logMAR 0; size error ≤ 0.50 px, off the pixel grid ≤ 0.03 px, arm error ≤ 0.39 px, thickest/thinnest arm 1.00
- ✔ sizes dpr 3, 3 m  | 11 sizes down to logMAR 0; size error ≤ 0.51 px, off the pixel grid ≤ 0.03 px, arm error ≤ 0.50 px, thickest/thinnest arm 1.00
- ✔ no console errors

### words

- ✔ ar: no technical word on 5 pages
- ✔ ar, service on: no technical word on 5 pages
- ✔ fr: no technical word on 5 pages
- ✔ fr, service on: no technical word on 5 pages
- ✔ assistant failures: a plain sentence and a prepared answer  | المساعد مشغول الآن. هذه إجابة معدّة مسبقاً، ويمكنك إعادة السؤال بعد قليل. / المساعد غير متاح الآن. هذه إجابة معدّة مسبقاً، ويمكنك إعادة 
- ✔ a page that breaks shows a polite message, menus included
- ✔ the other pages still open after it
- ✔ the check cannot be prepared: explained in plain words  | تعذّر تجهيز الفحص. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.
- ✔ the server gives no reason away  | {"error":"network"}
- ✔ no console errors
