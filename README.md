# Student Ranker — अपने आप चलने वाला बोट

- हर घंटे एक नोट (Instagram, Facebook) और हर 3 घंटे में एक रील (Instagram, Facebook, YouTube Shorts) ख़ुद बनाकर डालता है। समय बदलना हो तो `bot.json`।
- सामान `bank.json` से आता है: 984 नोट्स, 981 रीलें। सब हो जाने पर पहले से दोबारा शुरू। ऐप में नए प्रश्न जुड़ें तो लैपटॉप पर `python gen_bank.py`।
- `auto.mjs` बनाता है, `post.mjs` डालता है, `run.sh` एक पूरा चक्र है, `posted.json` याद रखता है कि क्या डल चुका।
- `check_bank.mjs` देखता है कि कोई लिखावट कटती तो नहीं।

## चालू करना
1. GitHub → Settings → Secrets and variables → Actions → **Secrets**: `META_PAGE_TOKEN`, `IG_USER_ID`, `FB_PAGE_ID`, `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`. ख़ुद भरें, किसी को न भेजें। जिसकी चाबी नहीं होगी, वह जगह छोड़ दी जाएगी।
2. वहीं **Variables** में `AUTO_POST` = `true`। रोकने के लिए इसे हटा दें।
3. एक बार तुरंत चलाना: Actions → Bot → Run workflow → `post` (सच में पोस्ट करता है) या `test` (सिर्फ़ नमूना बनाता है)।

आवाज़ `edge-tts` से आती है, जो Microsoft की अनौपचारिक मुफ़्त सेवा है; बंद हुई तो रीलें रुक जाएँगी।
