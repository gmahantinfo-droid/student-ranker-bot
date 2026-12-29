# Student Ranker — अपने आप चलने वाला बोट

रोज़ एक टॉपिक, तीन पोस्ट (भारत का समय, `bot.json` में):

| क्या | Instagram | Facebook | YouTube |
|---|---|---|---|
| हाथ से लिखे नोट्स जैसी तस्वीरें, पूरा टॉपिक (2 से 10 पेज) | सुबह 5:00 | सुबह 7:30 | – |
| उसी टॉपिक के 20 प्रश्न, वीडियो | सुबह 8:00 | सुबह 10:30 | दोपहर 1:00 |
| उसी टॉपिक की डॉक्यूमेंट्री, वीडियो (3 मिनट तक) | दोपहर 3:30 | शाम 6:00 | रात 8:30 |

- 91 टॉपिक बारी-बारी से; सब हो जाने पर पहले से दोबारा, प्रश्नों के अगले सेट के साथ। शुरू की तारीख़ `bot.json` का `start` है।
- सब कुछ मुफ़्त है: चित्र और पाठ `lessons/` में पहले से रखे हैं, आवाज़ `edge-tts` की है, बनाने का काम GitHub करता है। कोई AI क्रेडिट नहीं लगता।
- `make.mjs` बनाता है (`notes.html`, `quiz.html`, `film.html`, `voice.py`), `post.mjs` डालता है, `run.sh` एक चक्र है, `posted.json` याद रखता है कि क्या डल चुका। जो जगह मना कर दे, वहाँ उसी दिन 10, 20, 40, 60… मिनट बाद फिर कोशिश होती है।

## चालू और बंद
1. GitHub → Settings → Secrets and variables → Actions → **Secrets**: `META_PAGE_TOKEN`, `IG_USER_ID`, `FB_PAGE_ID`, `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`. ख़ुद भरें, किसी को न भेजें। जिसकी चाबी नहीं होगी, वह जगह छोड़ दी जाएगी। `META_PAGE_TOKEN` 15 फ़रवरी 2027 से पहले नया करना है।
2. **रोकना:** `bot.json` में `"on": false` करें, या Variables से `AUTO_POST` हटा दें। **चालू:** दोनों वापस, फिर Actions → Bot → Run workflow → `loop`।
3. नमूना देखना (कुछ पोस्ट नहीं होता): Actions → Bot → Run workflow → `test`।

## नया टॉपिक या प्रश्न (सिर्फ़ लैपटॉप पर)
`topics/*.txt` में पाठ, `topics/match.txt` में उसके शब्द और चित्र, `topics/extra.txt` में छोटे प्रश्न। फिर `python build_lessons.py`, `python cut_pics.py`, `node check.mjs notes`, और `bash make_repo.sh`।

आवाज़ `edge-tts` से आती है, जो Microsoft की अनौपचारिक मुफ़्त सेवा है; वह बंद हुई तो वीडियो रुक जाएँगे, नोट्स चलते रहेंगे।
