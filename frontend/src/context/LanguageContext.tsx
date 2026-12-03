import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export interface LanguageOption {
  code: string;
  englishName: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
}

export const INDIAN_LANGUAGES: LanguageOption[] = [
  { code: 'en', englishName: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'as', englishName: 'Assamese', nativeName: 'অসমীয়া', dir: 'ltr' },
  { code: 'bn', englishName: 'Bengali', nativeName: 'বাংলা', dir: 'ltr' },
  { code: 'brx', englishName: 'Bodo', nativeName: 'बड़ो', dir: 'ltr' },
  { code: 'doi', englishName: 'Dogri', nativeName: 'डोगरी', dir: 'ltr' },
  { code: 'gom', englishName: 'Goan Konkani', nativeName: 'गोवा कोंकणी', dir: 'ltr' },
  { code: 'gu', englishName: 'Gujarati', nativeName: 'ગુજરાતી', dir: 'ltr' },
  { code: 'hi', englishName: 'Hindi', nativeName: 'हिन्दी', dir: 'ltr' },
  { code: 'kn', englishName: 'Kannada', nativeName: 'ಕನ್ನಡ', dir: 'ltr' },
  { code: 'ks', englishName: 'Kashmiri', nativeName: 'कॉशुर', dir: 'rtl' },
  { code: 'mai', englishName: 'Maithili', nativeName: 'मैथिली', dir: 'ltr' },
  { code: 'ml', englishName: 'Malayalam', nativeName: 'മലയാളം', dir: 'ltr' },
  { code: 'mni', englishName: 'Manipuri', nativeName: 'মৈতৈলোন্', dir: 'ltr' },
  { code: 'mr', englishName: 'Marathi', nativeName: 'मराठी', dir: 'ltr' },
  { code: 'ne', englishName: 'Nepali', nativeName: 'नेपाली', dir: 'ltr' },
  { code: 'or', englishName: 'Odia', nativeName: 'ଓଡ଼ିଆ', dir: 'ltr' },
  { code: 'pa', englishName: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', dir: 'ltr' },
  { code: 'sa', englishName: 'Sanskrit', nativeName: 'संस्कृतम्', dir: 'ltr' },
  { code: 'sat', englishName: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', dir: 'ltr' },
  { code: 'sd', englishName: 'Sindhi', nativeName: 'سنڌي', dir: 'rtl' },
  { code: 'ta', englishName: 'Tamil', nativeName: 'தமிழ்', dir: 'ltr' },
  { code: 'te', englishName: 'Telugu', nativeName: 'తెలుగు', dir: 'ltr' },
  { code: 'ur', englishName: 'Urdu', nativeName: 'اردو', dir: 'rtl' },
];

export const BHASHINI_PLUGIN_URL = 'https://translation-plugin.bhashini.co.in/v2/website_translation_utility.js';

type Size = 'small' | 'normal' | 'large';
type Words = Record<string, string>;

const words: Record<string, Words> = {
  hi: {
    Home: 'मुखपृष्ठ', Workspaces: 'कार्यस्थल', Pipeline: 'कार्यप्रवाह', 'Sign in': 'साइन इन', 'Sign out': 'साइन आउट',
    'Report an issue': 'समस्या दर्ज करें', 'Report an Issue': 'समस्या दर्ज करें', 'Citizen Portal': 'नागरिक पोर्टल',
    'Authority Command': 'प्राधिकरण कमांड', 'GIS Hotspot Map': 'जीआईएस हॉटस्पॉट मानचित्र', 'Field Worker App': 'फील्ड कर्मचारी ऐप',
    'Field Crew App': 'फील्ड टीम ऐप', 'Report Incident': 'घटना दर्ज करें', 'My Submissions': 'मेरी प्रस्तुतियाँ',
    'My Profile': 'मेरी प्रोफ़ाइल', 'Active Queue': 'सक्रिय कतार', 'Completed Jobs': 'पूर्ण कार्य',
    'Civic issue types': 'नागरिक समस्या के प्रकार', 'Ticket stages': 'टिकट के चरण', 'Connected roles': 'जुड़ी भूमिकाएँ', 'Built for': 'इसके लिए निर्मित',
    Pothole: 'सड़क का गड्ढा', 'Garbage Accumulation': 'कचरे का जमाव', 'Damaged Streetlight': 'खराब स्ट्रीटलाइट',
    'Water Leakage': 'पानी का रिसाव', 'Drainage Problem': 'जल निकासी की समस्या', 'Roads & Public Works': 'सड़क और लोक निर्माण',
    'Sanitation & Solid Waste': 'स्वच्छता और ठोस कचरा', 'Electrical & Street Lighting': 'विद्युत और स्ट्रीट लाइटिंग',
    'Water Supply & Pipelines': 'जल आपूर्ति और पाइपलाइन', 'Drainage & Sewerage': 'जल निकासी और सीवरेज',
    Received: 'प्राप्त', 'Under Officer Review': 'अधिकारी की समीक्षा में', 'Team Assigned': 'टीम नियुक्त', 'Issue Fixed': 'समस्या ठीक हुई',
    Submitted: 'जमा किया गया', 'AI Analyzed': 'एआई द्वारा विश्लेषित', 'Authority Verified': 'प्राधिकरण द्वारा सत्यापित',
    'Assigned to Field': 'फील्ड टीम को सौंपा गया', 'In Progress': 'कार्य जारी', 'Verification Uploaded': 'सत्यापन अपलोड किया गया',
    Resolved: 'समाधान किया गया', Closed: 'बंद', Priority: 'प्राथमिकता', Department: 'विभाग', Location: 'स्थान', Status: 'स्थिति',
    Search: 'खोजें', Filter: 'फ़िल्टर', Confirm: 'पुष्टि करें', Override: 'बदलें', Cancel: 'रद्द करें', Save: 'सहेजें',
    'AI Pipeline: Online • 98.4% SLA': 'एआई पाइपलाइन: ऑनलाइन • 98.4% एसएलए',
  },
  pa: {
    Home: 'ਮੁੱਖ ਪੰਨਾ', Workspaces: 'ਕਾਰਜ-ਸਥਾਨ', Pipeline: 'ਕਾਰਜ-ਪ੍ਰਵਾਹ', 'Sign in': 'ਸਾਈਨ ਇਨ', 'Sign out': 'ਸਾਈਨ ਆਉਟ',
    'Report an issue': 'ਸਮੱਸਿਆ ਦਰਜ ਕਰੋ', 'Report an Issue': 'ਸਮੱਸਿਆ ਦਰਜ ਕਰੋ', 'Citizen Portal': 'ਨਾਗਰਿਕ ਪੋਰਟਲ',
    'Authority Command': 'ਅਥਾਰਟੀ ਕਮਾਂਡ', 'GIS Hotspot Map': 'GIS ਹੌਟਸਪੌਟ ਨਕਸ਼ਾ', 'Field Worker App': 'ਫੀਲਡ ਕਰਮਚਾਰੀ ਐਪ',
    'Field Crew App': 'ਫੀਲਡ ਟੀਮ ਐਪ', 'Report Incident': 'ਘਟਨਾ ਦਰਜ ਕਰੋ', 'My Submissions': 'ਮੇਰੀਆਂ ਰਿਪੋਰਟਾਂ',
    'My Profile': 'ਮੇਰੀ ਪ੍ਰੋਫ਼ਾਈਲ', 'Active Queue': 'ਸਰਗਰਮ ਕਤਾਰ', 'Completed Jobs': 'ਮੁਕੰਮਲ ਕੰਮ',
    'Civic issue types': 'ਨਾਗਰਿਕ ਸਮੱਸਿਆਵਾਂ ਦੀਆਂ ਕਿਸਮਾਂ', 'Ticket stages': 'ਟਿਕਟ ਦੇ ਪੜਾਅ', 'Connected roles': 'ਜੁੜੀਆਂ ਭੂਮਿਕਾਵਾਂ', 'Built for': 'ਲਈ ਬਣਾਇਆ ਗਿਆ',
    Pothole: 'ਸੜਕ ਦਾ ਟੋਆ', 'Garbage Accumulation': 'ਕੂੜੇ ਦਾ ਢੇਰ', 'Damaged Streetlight': 'ਖਰਾਬ ਸਟ੍ਰੀਟ ਲਾਈਟ',
    'Water Leakage': 'ਪਾਣੀ ਦੀ ਲੀਕੇਜ', 'Drainage Problem': 'ਨਿਕਾਸੀ ਦੀ ਸਮੱਸਿਆ', 'Roads & Public Works': 'ਸੜਕਾਂ ਅਤੇ ਲੋਕ ਨਿਰਮਾਣ',
    'Sanitation & Solid Waste': 'ਸਫ਼ਾਈ ਅਤੇ ਠੋਸ ਕੂੜਾ', 'Electrical & Street Lighting': 'ਬਿਜਲੀ ਅਤੇ ਸਟ੍ਰੀਟ ਲਾਈਟਿੰਗ',
    'Water Supply & Pipelines': 'ਜਲ ਸਪਲਾਈ ਅਤੇ ਪਾਈਪਲਾਈਨ', 'Drainage & Sewerage': 'ਨਿਕਾਸੀ ਅਤੇ ਸੀਵਰੇਜ',
    Received: 'ਪ੍ਰਾਪਤ', 'Under Officer Review': 'ਅਧਿਕਾਰੀ ਦੀ ਸਮੀਖਿਆ ਅਧੀਨ', 'Team Assigned': 'ਟੀਮ ਨਿਯੁਕਤ', 'Issue Fixed': 'ਸਮੱਸਿਆ ਹੱਲ ਹੋਈ',
    Submitted: 'ਜਮ੍ਹਾਂ ਕੀਤਾ', 'AI Analyzed': 'AI ਵੱਲੋਂ ਜਾਂਚਿਆ', 'Authority Verified': 'ਅਥਾਰਟੀ ਵੱਲੋਂ ਤਸਦੀਕ',
    'Assigned to Field': 'ਫੀਲਡ ਟੀਮ ਨੂੰ ਸੌਂਪਿਆ', 'In Progress': 'ਕੰਮ ਜਾਰੀ', 'Verification Uploaded': 'ਤਸਦੀਕ ਅੱਪਲੋਡ ਕੀਤੀ',
    Resolved: 'ਹੱਲ ਕੀਤਾ', Closed: 'ਬੰਦ', Priority: 'ਤਰਜੀਹ', Department: 'ਵਿਭਾਗ', Location: 'ਟਿਕਾਣਾ', Status: 'ਸਥਿਤੀ',
    Search: 'ਖੋਜੋ', Filter: 'ਫਿਲਟਰ', Confirm: 'ਪੁਸ਼ਟੀ ਕਰੋ', Override: 'ਬਦਲੋ', Cancel: 'ਰੱਦ ਕਰੋ', Save: 'ਸੰਭਾਲੋ',
    'AI Pipeline: Online • 98.4% SLA': 'AI ਪਾਈਪਲਾਈਨ: ਆਨਲਾਈਨ • 98.4% SLA',
  },
  ml: {
    Home: 'ഹോം', Workspaces: 'പ്രവർത്തന ഇടങ്ങൾ', Pipeline: 'പ്രവർത്തനക്രമം', 'Sign in': 'സൈൻ ഇൻ', 'Sign out': 'സൈൻ ഔട്ട്',
    'Report an issue': 'പ്രശ്നം റിപ്പോർട്ട് ചെയ്യുക', 'Report an Issue': 'പ്രശ്നം റിപ്പോർട്ട് ചെയ്യുക', 'Citizen Portal': 'പൗര പോർട്ടൽ',
    'Authority Command': 'അധികാര കേന്ദ്രം', 'GIS Hotspot Map': 'GIS ഹോട്ട്‌സ്‌പോട്ട് മാപ്പ്', 'Field Worker App': 'ഫീൽഡ് ജീവനക്കാരുടെ ആപ്പ്',
    'Field Crew App': 'ഫീൽഡ് സംഘത്തിന്റെ ആപ്പ്', 'Report Incident': 'സംഭവം റിപ്പോർട്ട് ചെയ്യുക', 'My Submissions': 'എന്റെ റിപ്പോർട്ടുകൾ',
    'My Profile': 'എന്റെ പ്രൊഫൈൽ', 'Active Queue': 'സജീവ ക്യൂ', 'Completed Jobs': 'പൂർത്തിയായ ജോലികൾ',
    'Civic issue types': 'പൗര പ്രശ്നങ്ങളുടെ തരം', 'Ticket stages': 'ടിക്കറ്റ് ഘട്ടങ്ങൾ', 'Connected roles': 'ബന്ധപ്പെട്ട ചുമതലകൾ', 'Built for': 'ഇതിനായി നിർമ്മിച്ചത്',
    Pothole: 'റോഡിലെ കുഴി', 'Garbage Accumulation': 'മാലിന്യക്കൂമ്പാരം', 'Damaged Streetlight': 'തകരാറായ തെരുവുവിളക്ക്',
    'Water Leakage': 'ജല ചോർച്ച', 'Drainage Problem': 'ഓട പ്രശ്നം', 'Roads & Public Works': 'റോഡുകളും പൊതുമരാമത്തും',
    'Sanitation & Solid Waste': 'ശുചിത്വവും ഖരമാലിന്യവും', 'Electrical & Street Lighting': 'വൈദ്യുതിയും തെരുവുവിളക്കുകളും',
    'Water Supply & Pipelines': 'ജലവിതരണവും പൈപ്പുകളും', 'Drainage & Sewerage': 'ഓടകളും മലിനജല സംവിധാനവും',
    Received: 'ലഭിച്ചു', 'Under Officer Review': 'ഉദ്യോഗസ്ഥ പരിശോധനയിൽ', 'Team Assigned': 'സംഘത്തെ നിയോഗിച്ചു', 'Issue Fixed': 'പ്രശ്നം പരിഹരിച്ചു',
    Submitted: 'സമർപ്പിച്ചു', 'AI Analyzed': 'AI വിശകലനം ചെയ്തു', 'Authority Verified': 'അധികാരി സ്ഥിരീകരിച്ചു',
    'Assigned to Field': 'ഫീൽഡ് സംഘത്തിന് നൽകി', 'In Progress': 'പുരോഗതിയിൽ', 'Verification Uploaded': 'സ്ഥിരീകരണം അപ്‌ലോഡ് ചെയ്തു',
    Resolved: 'പരിഹരിച്ചു', Closed: 'അടച്ചു', Priority: 'മുൻഗണന', Department: 'വകുപ്പ്', Location: 'സ്ഥലം', Status: 'നില',
    Search: 'തിരയുക', Filter: 'ഫിൽട്ടർ', Confirm: 'സ്ഥിരീകരിക്കുക', Override: 'മാറ്റുക', Cancel: 'റദ്ദാക്കുക', Save: 'സേവ് ചെയ്യുക',
    'AI Pipeline: Online • 98.4% SLA': 'AI പ്രവർത്തനക്രമം: ഓൺലൈൻ • 98.4% SLA',
  },
  ta: {
    Home: 'முகப்பு', Workspaces: 'பணியிடங்கள்', Pipeline: 'செயல்முறை', 'Sign in': 'உள்நுழை', 'Sign out': 'வெளியேறு',
    'Report an issue': 'சிக்கலைப் புகாரளி', 'Report an Issue': 'சிக்கலைப் புகாரளி', 'Citizen Portal': 'குடிமக்கள் தளம்',
    'Authority Command': 'அதிகார மையம்', 'GIS Hotspot Map': 'GIS புகைமைய வரைபடம்', 'Field Worker App': 'களப்பணியாளர் செயலி',
    'Field Crew App': 'களக்குழு செயலி', 'Report Incident': 'சம்பவத்தைப் புகாரளி', 'My Submissions': 'எனது சமர்ப்பிப்புகள்',
    'My Profile': 'எனது சுயவிவரம்', 'Active Queue': 'செயலில் உள்ள வரிசை', 'Completed Jobs': 'முடிந்த பணிகள்',
    'Civic issue types': 'குடிமைப் பிரச்சினை வகைகள்', 'Ticket stages': 'சீட்டு நிலைகள்', 'Connected roles': 'இணைக்கப்பட்ட பொறுப்புகள்', 'Built for': 'இதற்காக உருவாக்கப்பட்டது',
    Pothole: 'சாலைக் குழி', 'Garbage Accumulation': 'குப்பைக் குவியல்', 'Damaged Streetlight': 'பழுதான தெருவிளக்கு',
    'Water Leakage': 'நீர் கசிவு', 'Drainage Problem': 'வடிகால் பிரச்சினை', 'Roads & Public Works': 'சாலைகள் மற்றும் பொதுப்பணிகள்',
    'Sanitation & Solid Waste': 'துப்புரவு மற்றும் திடக்கழிவு', 'Electrical & Street Lighting': 'மின்சாரம் மற்றும் தெருவிளக்குகள்',
    'Water Supply & Pipelines': 'குடிநீர் வழங்கல் மற்றும் குழாய்கள்', 'Drainage & Sewerage': 'வடிகால் மற்றும் கழிவுநீர்',
    Received: 'பெறப்பட்டது', 'Under Officer Review': 'அலுவலர் ஆய்வில்', 'Team Assigned': 'குழு ஒதுக்கப்பட்டது', 'Issue Fixed': 'பிரச்சினை சரிசெய்யப்பட்டது',
    Submitted: 'சமர்ப்பிக்கப்பட்டது', 'AI Analyzed': 'AI ஆய்வு செய்தது', 'Authority Verified': 'அதிகாரி சரிபார்த்தார்',
    'Assigned to Field': 'களக்குழுவுக்கு ஒதுக்கப்பட்டது', 'In Progress': 'நடைபெறுகிறது', 'Verification Uploaded': 'சரிபார்ப்பு பதிவேற்றப்பட்டது',
    Resolved: 'தீர்க்கப்பட்டது', Closed: 'மூடப்பட்டது', Priority: 'முன்னுரிமை', Department: 'துறை', Location: 'இடம்', Status: 'நிலை',
    Search: 'தேடு', Filter: 'வடிகட்டி', Confirm: 'உறுதிசெய்', Override: 'மாற்று', Cancel: 'ரத்து செய்', Save: 'சேமி',
    'AI Pipeline: Online • 98.4% SLA': 'AI செயல்முறை: ஆன்லைன் • 98.4% SLA',
  },
  te: {
    Home: 'హోమ్', Workspaces: 'కార్యస్థలాలు', Pipeline: 'పని క్రమం', 'Sign in': 'సైన్ ఇన్', 'Sign out': 'సైన్ అవుట్',
    'Report an issue': 'సమస్యను నివేదించండి', 'Report an Issue': 'సమస్యను నివేదించండి', 'Citizen Portal': 'పౌర పోర్టల్',
    'Authority Command': 'అధికార కేంద్రం', 'GIS Hotspot Map': 'GIS హాట్‌స్పాట్ మ్యాప్', 'Field Worker App': 'ఫీల్డ్ సిబ్బంది యాప్',
    'Field Crew App': 'ఫీల్డ్ బృందం యాప్', 'Report Incident': 'సంఘటనను నివేదించండి', 'My Submissions': 'నా సమర్పణలు',
    'My Profile': 'నా ప్రొఫైల్', 'Active Queue': 'సక్రియ క్యూ', 'Completed Jobs': 'పూర్తయిన పనులు',
    'Civic issue types': 'పౌర సమస్యల రకాలు', 'Ticket stages': 'టికెట్ దశలు', 'Connected roles': 'అనుసంధాన పాత్రలు', 'Built for': 'దీని కోసం నిర్మితం',
    Pothole: 'రోడ్డుపై గుంత', 'Garbage Accumulation': 'చెత్త పేరుకుపోవడం', 'Damaged Streetlight': 'పాడైన వీధి దీపం',
    'Water Leakage': 'నీటి లీకేజీ', 'Drainage Problem': 'మురుగు కాలువ సమస్య', 'Roads & Public Works': 'రోడ్లు మరియు ప్రజా పనులు',
    'Sanitation & Solid Waste': 'పారిశుధ్యం మరియు ఘన వ్యర్థాలు', 'Electrical & Street Lighting': 'విద్యుత్ మరియు వీధి దీపాలు',
    'Water Supply & Pipelines': 'నీటి సరఫరా మరియు పైప్‌లైన్లు', 'Drainage & Sewerage': 'డ్రైనేజీ మరియు మురుగునీరు',
    Received: 'అందింది', 'Under Officer Review': 'అధికారి పరిశీలనలో', 'Team Assigned': 'బృందం కేటాయించబడింది', 'Issue Fixed': 'సమస్య పరిష్కరించబడింది',
    Submitted: 'సమర్పించబడింది', 'AI Analyzed': 'AI విశ్లేషించింది', 'Authority Verified': 'అధికారి ధృవీకరించారు',
    'Assigned to Field': 'ఫీల్డ్ బృందానికి కేటాయించబడింది', 'In Progress': 'పురోగతిలో ఉంది', 'Verification Uploaded': 'ధృవీకరణ అప్‌లోడ్ చేయబడింది',
    Resolved: 'పరిష్కరించబడింది', Closed: 'మూసివేయబడింది', Priority: 'ప్రాధాన్యత', Department: 'శాఖ', Location: 'ప్రదేశం', Status: 'స్థితి',
    Search: 'వెతకండి', Filter: 'ఫిల్టర్', Confirm: 'నిర్ధారించండి', Override: 'మార్చండి', Cancel: 'రద్దు చేయండి', Save: 'భద్రపరచండి',
    'AI Pipeline: Online • 98.4% SLA': 'AI పని క్రమం: ఆన్‌లైన్ • 98.4% SLA',
  },
  bn: {
    Home: 'হোম', Workspaces: 'কর্মক্ষেত্র', Pipeline: 'কাজের ধাপ', 'Sign in': 'সাইন ইন', 'Sign out': 'সাইন আউট',
    'Report an issue': 'সমস্যা জানান', 'Report an Issue': 'সমস্যা জানান', 'Citizen Portal': 'নাগরিক পোর্টাল',
    'Authority Command': 'কর্তৃপক্ষ কমান্ড', 'GIS Hotspot Map': 'GIS হটস্পট মানচিত্র', 'Field Worker App': 'মাঠকর্মী অ্যাপ',
    'Field Crew App': 'মাঠকর্মী দল অ্যাপ', 'Report Incident': 'ঘটনা জানান', 'My Submissions': 'আমার জমা',
    'My Profile': 'আমার প্রোফাইল', 'Active Queue': 'সক্রিয় সারি', 'Completed Jobs': 'সম্পন্ন কাজ',
    'Civic issue types': 'নাগরিক সমস্যার ধরন', 'Ticket stages': 'টিকিটের ধাপ', 'Connected roles': 'সংযুক্ত ভূমিকা', 'Built for': 'এর জন্য তৈরি',
    Pothole: 'রাস্তার গর্ত', 'Garbage Accumulation': 'আবর্জনার স্তূপ', 'Damaged Streetlight': 'নষ্ট রাস্তার আলো',
    'Water Leakage': 'জল লিক', 'Drainage Problem': 'নিকাশি সমস্যা', 'Roads & Public Works': 'সড়ক ও গণপূর্ত',
    'Sanitation & Solid Waste': 'পরিচ্ছন্নতা ও কঠিন বর্জ্য', 'Electrical & Street Lighting': 'বিদ্যুৎ ও রাস্তার আলো',
    'Water Supply & Pipelines': 'জল সরবরাহ ও পাইপলাইন', 'Drainage & Sewerage': 'নিকাশি ও পয়ঃনিষ্কাশন',
    Received: 'গৃহীত', 'Under Officer Review': 'কর্মকর্তার পর্যালোচনায়', 'Team Assigned': 'দল নির্ধারিত', 'Issue Fixed': 'সমস্যা মেরামত হয়েছে',
    Submitted: 'জমা হয়েছে', 'AI Analyzed': 'AI বিশ্লেষণ করেছে', 'Authority Verified': 'কর্তৃপক্ষ যাচাই করেছে',
    'Assigned to Field': 'মাঠদলে পাঠানো হয়েছে', 'In Progress': 'চলছে', 'Verification Uploaded': 'যাচাই আপলোড হয়েছে',
    Resolved: 'সমাধান হয়েছে', Closed: 'বন্ধ', Priority: 'অগ্রাধিকার', Department: 'বিভাগ', Location: 'অবস্থান', Status: 'অবস্থা',
    Search: 'খুঁজুন', Filter: 'ফিল্টার', Confirm: 'নিশ্চিত করুন', Override: 'পরিবর্তন করুন', Cancel: 'বাতিল', Save: 'সংরক্ষণ',
    'AI Pipeline: Online • 98.4% SLA': 'AI কাজের ধাপ: অনলাইন • 98.4% SLA',
  },
  mr: {
    Home: 'मुख्यपृष्ठ', Workspaces: 'कार्यस्थळे', Pipeline: 'कार्यप्रवाह', 'Sign in': 'साइन इन', 'Sign out': 'साइन आउट',
    'Report an issue': 'समस्या नोंदवा', 'Report an Issue': 'समस्या नोंदवा', 'Citizen Portal': 'नागरिक पोर्टल',
    'Authority Command': 'प्राधिकरण नियंत्रण', 'GIS Hotspot Map': 'GIS हॉटस्पॉट नकाशा', 'Field Worker App': 'क्षेत्र कर्मचारी अॅप',
    'Field Crew App': 'क्षेत्र पथक अॅप', 'Report Incident': 'घटना नोंदवा', 'My Submissions': 'माझ्या नोंदी',
    'My Profile': 'माझे प्रोफाइल', 'Active Queue': 'सक्रिय रांग', 'Completed Jobs': 'पूर्ण कामे',
    'Civic issue types': 'नागरी समस्यांचे प्रकार', 'Ticket stages': 'तिकिटाचे टप्पे', 'Connected roles': 'जोडलेल्या भूमिका', 'Built for': 'यासाठी तयार',
    Pothole: 'रस्त्यावरील खड्डा', 'Garbage Accumulation': 'कचऱ्याचा ढीग', 'Damaged Streetlight': 'बंद पथदिवा',
    'Water Leakage': 'पाण्याची गळती', 'Drainage Problem': 'जलनिस्सारण समस्या', 'Roads & Public Works': 'रस्ते आणि सार्वजनिक बांधकाम',
    'Sanitation & Solid Waste': 'स्वच्छता आणि घनकचरा', 'Electrical & Street Lighting': 'विद्युत आणि पथदिवे',
    'Water Supply & Pipelines': 'पाणीपुरवठा आणि पाइपलाइन', 'Drainage & Sewerage': 'जलनिस्सारण आणि सांडपाणी',
    Received: 'प्राप्त', 'Under Officer Review': 'अधिकाऱ्याच्या तपासणीत', 'Team Assigned': 'पथक नियुक्त', 'Issue Fixed': 'समस्या दुरुस्त',
    Submitted: 'सबमिट केले', 'AI Analyzed': 'AI ने विश्लेषण केले', 'Authority Verified': 'प्राधिकरणाने पडताळले',
    'Assigned to Field': 'क्षेत्र पथकाला दिले', 'In Progress': 'काम सुरू', 'Verification Uploaded': 'पडताळणी अपलोड केली',
    Resolved: 'निराकरण झाले', Closed: 'बंद', Priority: 'प्राधान्य', Department: 'विभाग', Location: 'ठिकाण', Status: 'स्थिती',
    Search: 'शोधा', Filter: 'फिल्टर', Confirm: 'पुष्टी करा', Override: 'बदला', Cancel: 'रद्द करा', Save: 'जतन करा',
    'AI Pipeline: Online • 98.4% SLA': 'AI कार्यप्रवाह: ऑनलाइन • 98.4% SLA',
  },
  gu: {
    Home: 'મુખ્ય પૃષ્ઠ', Workspaces: 'કાર્યસ્થળો', Pipeline: 'કાર્યપ્રવાહ', 'Sign in': 'સાઇન ઇન', 'Sign out': 'સાઇન આઉટ',
    'Report an issue': 'સમસ્યાની જાણ કરો', 'Report an Issue': 'સમસ્યાની જાણ કરો', 'Citizen Portal': 'નાગરિક પોર્ટલ',
    'Authority Command': 'સત્તા નિયંત્રણ', 'GIS Hotspot Map': 'GIS હોટસ્પોટ નકશો', 'Field Worker App': 'ક્ષેત્ર કર્મચારી એપ',
    'Field Crew App': 'ક્ષેત્ર ટીમ એપ', 'Report Incident': 'ઘટનાની જાણ કરો', 'My Submissions': 'મારી રજૂઆતો',
    'My Profile': 'મારી પ્રોફાઇલ', 'Active Queue': 'સક્રિય કતાર', 'Completed Jobs': 'પૂર્ણ થયેલ કામ',
    'Civic issue types': 'નાગરિક સમસ્યાના પ્રકાર', 'Ticket stages': 'ટિકિટના તબક્કા', 'Connected roles': 'જોડાયેલી ભૂમિકાઓ', 'Built for': 'માટે બનાવેલ',
    Pothole: 'રસ્તાનો ખાડો', 'Garbage Accumulation': 'કચરાનો ઢગલો', 'Damaged Streetlight': 'ખરાબ સ્ટ્રીટલાઇટ',
    'Water Leakage': 'પાણીનું લીકેજ', 'Drainage Problem': 'ડ્રેનેજની સમસ્યા', 'Roads & Public Works': 'રસ્તા અને જાહેર બાંધકામ',
    'Sanitation & Solid Waste': 'સ્વચ્છતા અને ઘન કચરો', 'Electrical & Street Lighting': 'વીજળી અને સ્ટ્રીટ લાઇટિંગ',
    'Water Supply & Pipelines': 'પાણી પુરવઠો અને પાઇપલાઇન', 'Drainage & Sewerage': 'ડ્રેનેજ અને ગટર વ્યવસ્થા',
    Received: 'પ્રાપ્ત', 'Under Officer Review': 'અધિકારીની સમીક્ષા હેઠળ', 'Team Assigned': 'ટીમ સોંપાઈ', 'Issue Fixed': 'સમસ્યા ઉકેલાઈ',
    Submitted: 'સબમિટ થયું', 'AI Analyzed': 'AI દ્વારા વિશ્લેષિત', 'Authority Verified': 'સત્તાધિકારી દ્વારા ચકાસાયેલ',
    'Assigned to Field': 'ક્ષેત્ર ટીમને સોંપ્યું', 'In Progress': 'પ્રગતિમાં', 'Verification Uploaded': 'ચકાસણી અપલોડ થઈ',
    Resolved: 'ઉકેલાયું', Closed: 'બંધ', Priority: 'પ્રાથમિકતા', Department: 'વિભાગ', Location: 'સ્થળ', Status: 'સ્થિતિ',
    Search: 'શોધો', Filter: 'ફિલ્ટર', Confirm: 'પુષ્ટિ કરો', Override: 'બદલો', Cancel: 'રદ કરો', Save: 'સાચવો',
    'AI Pipeline: Online • 98.4% SLA': 'AI કાર્યપ્રવાહ: ઓનલાઇન • 98.4% SLA',
  },
  kn: {
    Home: 'ಮುಖಪುಟ', Workspaces: 'ಕಾರ್ಯಸ್ಥಳಗಳು', Pipeline: 'ಕಾರ್ಯಹರಿವು', 'Sign in': 'ಸೈನ್ ಇನ್', 'Sign out': 'ಸೈನ್ ಔಟ್',
    'Report an issue': 'ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ', 'Report an Issue': 'ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ', 'Citizen Portal': 'ನಾಗರಿಕ ಪೋರ್ಟಲ್',
    'Authority Command': 'ಅಧಿಕಾರ ಕೇಂದ್ರ', 'GIS Hotspot Map': 'GIS ಹಾಟ್‌ಸ್ಪಾಟ್ ನಕ್ಷೆ', 'Field Worker App': 'ಕ್ಷೇತ್ರ ಸಿಬ್ಬಂದಿ ಆಪ್',
    'Field Crew App': 'ಕ್ಷೇತ್ರ ತಂಡದ ಆಪ್', 'Report Incident': 'ಘಟನೆ ವರದಿ ಮಾಡಿ', 'My Submissions': 'ನನ್ನ ಸಲ್ಲಿಕೆಗಳು',
    'My Profile': 'ನನ್ನ ಪ್ರೊಫೈಲ್', 'Active Queue': 'ಸಕ್ರಿಯ ಸರದಿ', 'Completed Jobs': 'ಪೂರ್ಣಗೊಂಡ ಕೆಲಸಗಳು',
    'Civic issue types': 'ನಾಗರಿಕ ಸಮಸ್ಯೆಗಳ ವಿಧಗಳು', 'Ticket stages': 'ಟಿಕೆಟ್ ಹಂತಗಳು', 'Connected roles': 'ಸಂಪರ್ಕಿತ ಪಾತ್ರಗಳು', 'Built for': 'ಇದಕ್ಕಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ',
    Pothole: 'ರಸ್ತೆಯ ಗುಂಡಿ', 'Garbage Accumulation': 'ಕಸದ ರಾಶಿ', 'Damaged Streetlight': 'ಹಾಳಾದ ಬೀದಿ ದೀಪ',
    'Water Leakage': 'ನೀರಿನ ಸೋರಿಕೆ', 'Drainage Problem': 'ಚರಂಡಿ ಸಮಸ್ಯೆ', 'Roads & Public Works': 'ರಸ್ತೆಗಳು ಮತ್ತು ಸಾರ್ವಜನಿಕ ಕಾಮಗಾರಿ',
    'Sanitation & Solid Waste': 'ನೈರ್ಮಲ್ಯ ಮತ್ತು ಘನ ತ್ಯಾಜ್ಯ', 'Electrical & Street Lighting': 'ವಿದ್ಯುತ್ ಮತ್ತು ಬೀದಿ ದೀಪಗಳು',
    'Water Supply & Pipelines': 'ನೀರು ಸರಬರಾಜು ಮತ್ತು ಪೈಪ್‌ಲೈನ್', 'Drainage & Sewerage': 'ಚರಂಡಿ ಮತ್ತು ಒಳಚರಂಡಿ',
    Received: 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ', 'Under Officer Review': 'ಅಧಿಕಾರಿ ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ', 'Team Assigned': 'ತಂಡ ನಿಯೋಜಿಸಲಾಗಿದೆ', 'Issue Fixed': 'ಸಮಸ್ಯೆ ಸರಿಪಡಿಸಲಾಗಿದೆ',
    Submitted: 'ಸಲ್ಲಿಸಲಾಗಿದೆ', 'AI Analyzed': 'AI ವಿಶ್ಲೇಷಿಸಿದೆ', 'Authority Verified': 'ಅಧಿಕಾರಿಯಿಂದ ಪರಿಶೀಲಿಸಲಾಗಿದೆ',
    'Assigned to Field': 'ಕ್ಷೇತ್ರ ತಂಡಕ್ಕೆ ನಿಯೋಜಿಸಲಾಗಿದೆ', 'In Progress': 'ಪ್ರಗತಿಯಲ್ಲಿದೆ', 'Verification Uploaded': 'ಪರಿಶೀಲನೆ ಅಪ್‌ಲೋಡ್ ಆಗಿದೆ',
    Resolved: 'ಪರಿಹರಿಸಲಾಗಿದೆ', Closed: 'ಮುಚ್ಚಲಾಗಿದೆ', Priority: 'ಆದ್ಯತೆ', Department: 'ಇಲಾಖೆ', Location: 'ಸ್ಥಳ', Status: 'ಸ್ಥಿತಿ',
    Search: 'ಹುಡುಕಿ', Filter: 'ಫಿಲ್ಟರ್', Confirm: 'ದೃಢೀಕರಿಸಿ', Override: 'ಬದಲಿಸಿ', Cancel: 'ರದ್ದುಮಾಡಿ', Save: 'ಉಳಿಸಿ',
    'AI Pipeline: Online • 98.4% SLA': 'AI ಕಾರ್ಯಹರಿವು: ಆನ್‌ಲೈನ್ • 98.4% SLA',
  },
};

const statusWords: Record<string, Words> = {
  hi: { 'AI Triaged': words.hi['AI Analyzed'], Assigned: words.hi['Assigned to Field'], 'Decrease text size': 'पाठ छोटा करें', 'Reset text size': 'पाठ का आकार रीसेट करें', 'Increase text size': 'पाठ बड़ा करें', 'Toggle high contrast': 'उच्च कंट्रास्ट बदलें' },
  pa: { 'AI Triaged': words.pa['AI Analyzed'], Assigned: words.pa['Assigned to Field'], 'Decrease text size': 'ਲਿਖਤ ਛੋਟੀ ਕਰੋ', 'Reset text size': 'ਲਿਖਤ ਦਾ ਆਕਾਰ ਮੁੜ ਸੈੱਟ ਕਰੋ', 'Increase text size': 'ਲਿਖਤ ਵੱਡੀ ਕਰੋ', 'Toggle high contrast': 'ਉੱਚਾ ਕਨਟਰਾਸਟ ਬਦਲੋ' },
  ml: { 'AI Triaged': words.ml['AI Analyzed'], Assigned: words.ml['Assigned to Field'], 'Decrease text size': 'അക്ഷര വലുപ്പം കുറയ്ക്കുക', 'Reset text size': 'അക്ഷര വലുപ്പം പുനഃക്രമീകരിക്കുക', 'Increase text size': 'അക്ഷര വലുപ്പം കൂട്ടുക', 'Toggle high contrast': 'ഉയർന്ന കോൺട്രാസ്റ്റ് മാറ്റുക' },
  ta: { 'AI Triaged': words.ta['AI Analyzed'], Assigned: words.ta['Assigned to Field'], 'Decrease text size': 'எழுத்து அளவைக் குறை', 'Reset text size': 'எழுத்து அளவை மீட்டமை', 'Increase text size': 'எழுத்து அளவை அதிகரி', 'Toggle high contrast': 'உயர் மாறுபாட்டை மாற்று' },
  te: { 'AI Triaged': words.te['AI Analyzed'], Assigned: words.te['Assigned to Field'], 'Decrease text size': 'అక్షర పరిమాణం తగ్గించు', 'Reset text size': 'అక్షర పరిమాణాన్ని రీసెట్ చేయి', 'Increase text size': 'అక్షర పరిమాణం పెంచు', 'Toggle high contrast': 'అధిక కాంట్రాస్ట్ మార్చు' },
  bn: { 'AI Triaged': words.bn['AI Analyzed'], Assigned: words.bn['Assigned to Field'], 'Decrease text size': 'লেখার আকার কমান', 'Reset text size': 'লেখার আকার পুনরায় সেট করুন', 'Increase text size': 'লেখার আকার বাড়ান', 'Toggle high contrast': 'উচ্চ কনট্রাস্ট পরিবর্তন করুন' },
  mr: { 'AI Triaged': words.mr['AI Analyzed'], Assigned: words.mr['Assigned to Field'], 'Decrease text size': 'मजकूराचा आकार कमी करा', 'Reset text size': 'मजकूराचा आकार रीसेट करा', 'Increase text size': 'मजकूराचा आकार वाढवा', 'Toggle high contrast': 'उच्च कॉन्ट्रास्ट बदला' },
  gu: { 'AI Triaged': words.gu['AI Analyzed'], Assigned: words.gu['Assigned to Field'], 'Decrease text size': 'લખાણનું કદ ઘટાડો', 'Reset text size': 'લખાણનું કદ ફરી સેટ કરો', 'Increase text size': 'લખાણનું કદ વધારો', 'Toggle high contrast': 'હાઈ કોન્ટ્રાસ્ટ બદલો' },
  kn: { 'AI Triaged': words.kn['AI Analyzed'], Assigned: words.kn['Assigned to Field'], 'Decrease text size': 'ಪಠ್ಯದ ಗಾತ್ರ ಕಡಿಮೆಮಾಡಿ', 'Reset text size': 'ಪಠ್ಯದ ಗಾತ್ರ ಮರುಹೊಂದಿಸಿ', 'Increase text size': 'ಪಠ್ಯದ ಗಾತ್ರ ಹೆಚ್ಚಿಸಿ', 'Toggle high contrast': 'ಹೆಚ್ಚಿನ ಕಾಂಟ್ರಾಸ್ಟ್ ಬದಲಿಸಿ' },
};

Object.entries(statusWords).forEach(([code, val]) => Object.assign(words[code], val));

interface Ctx {
  code: string;
  lang: LanguageOption;
  setCode: (code: string) => void;
  size: Size;
  setSize: (size: Size) => void;
  contrast: boolean;
  setContrast: (on: boolean) => void;
  isTranslating: boolean;
}

const LanguageCtx = createContext<Ctx | null>(null);
const sizeMap: Record<Size, string> = { small: '93.75%', normal: '100%', large: '106.25%' };
const store = (key: string, val: string) => { try { localStorage.setItem(key, val); } catch { } };
const read = (key: string, val: string) => { try { return localStorage.getItem(key) || val; } catch { return val; } };
const origMap = new WeakMap<Text, string>();
const shownMap = new WeakMap<Text, string>();
const textTargets = new WeakMap<Text, Target>();
const textNodes = new Set<Text>();
type Target = { node: Text | Element; attr?: string };
const attrOrigMap = new WeakMap<Element, Map<string, string>>();
const attrShownMap = new WeakMap<Element, Map<string, string>>();
const attrTargets = new WeakMap<Element, Map<string, Target>>();
const targets = new Set<Target>();
const cacheKey = (code: string) => `cp_tr_${code}`;
const canTranslate = (el: Element) => {
  if (el.closest('script,style,noscript,code,pre,svg,input,textarea,select,[contenteditable="true"],[data-no-translate="true"],[data-user-content="true"],[aria-hidden="true"]')) return false;
  return Boolean(el.closest('[data-ui-translate="true"],nav,header,footer,aside,button,h1,h2,h3,h4,h5,h6,[role="navigation"],[role="tablist"],th'));
};
const canBatchTranslate = (el: Element) => Boolean(el.closest('[data-ui-translate="true"]'));
const getCache = (code: string): Words => {
  try { return JSON.parse(localStorage.getItem(cacheKey(code)) || '{}') as Words; } catch { return {}; }
};
const putCache = (code: string, cache: Words) => {
  try {
    const pairs = Object.entries(cache).slice(-1200);
    localStorage.setItem(cacheKey(code), JSON.stringify(Object.fromEntries(pairs)));
  } catch { }
};
const protectedText = (val: string) =>
  !val.trim() || !/[A-Za-z]/.test(val) || val.length > 280 || /^[\d\s.,:%+−–—/()]+$/.test(val) ||
  /^(?:P[1-4]|[A-Z]{1,4}\d{1,})$/.test(val.trim()) ||
  /(?:[A-Z]{2,}(?:-[A-Z0-9]+){1,}|[\w.+-]+@[\w.-]+\.[A-Z]{2,}|\+?\d[\d\s()-]{7,}\d)/i.test(val) ||
  /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(val) || /-?\d{1,3}\.\d{3,}/.test(val);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [code, setCode] = useState(() => INDIAN_LANGUAGES.some((x) => x.code === read('citypulse-language', 'en')) ? read('citypulse-language', 'en') : 'en');
  const [size, setSize] = useState<Size>(() => {
    const val = read('citypulse-font-size', 'normal');
    return val === 'small' || val === 'large' ? val : 'normal';
  });
  const [contrast, setContrast] = useState(() => read('citypulse-high-contrast', 'false') === 'true');
  const [isTranslating, setIsTranslating] = useState(false);
  const lang = INDIAN_LANGUAGES.find((x) => x.code === code) || INDIAN_LANGUAGES[0];

  useEffect(() => {
    document.documentElement.lang = lang.code;
    document.documentElement.dir = lang.dir;
    store('citypulse-language', lang.code);
  }, [lang]);

  useEffect(() => {
    document.documentElement.style.fontSize = sizeMap[size];
    store('citypulse-font-size', size);
  }, [size]);

  useEffect(() => {
    document.documentElement.classList.toggle('a11y-high-contrast', contrast);
    store('citypulse-high-contrast', String(contrast));
  }, [contrast]);

  useEffect(() => {
    const body = document.body;
    const to = words[code] || {};
    const cache = getCache(code);
    const pending = new Map<string, Set<Target>>();
    const touched = new Set<Text>();
    const added = new Set<Text>();
    const attrSet = new Set<Element>();
    let timer = 0;
    let dead = false;
    let busy = false;
    const trim = (val: string) => {
      const hit = val.match(/^(\s*)([\s\S]*?\S)(\s*)$/);
      return hit ? { pre: hit[1], body: hit[2], post: hit[3] } : null;
    };
    const baseOf = (node: Text) => {
      const cur = node.nodeValue || '';
      const shown = shownMap.get(node);
      if (shown && cur === shown) return origMap.get(node) || cur;
      if (!origMap.has(node) || shown) origMap.set(node, cur);
      shownMap.delete(node);
      textNodes.add(node);
      return origMap.get(node) || cur;
    };
    const put = (node: Text, base: string, val: string) => {
      const a = trim(base);
      if (!a || node.nodeValue === val) return;
      const next = `${a.pre}${val}${a.post}`;
      shownMap.set(node, next);
      node.nodeValue = next;
      touched.add(node);
    };
    const attrBase = (el: Element, attr: string) => {
      const cur = el.getAttribute(attr) || '';
      const shown = attrShownMap.get(el)?.get(attr);
      const org = attrOrigMap.get(el) || new Map<string, string>();
      if (shown && shown === cur) return org.get(attr) || cur;
      org.set(attr, cur);
      attrOrigMap.set(el, org);
      attrShownMap.get(el)?.delete(attr);
      attrSet.add(el);
      return cur;
    };
    const putAttr = (el: Element, attr: string, base: string, val: string) => {
      if (!base || base === val || el.getAttribute(attr) === val) return;
      const shown = attrShownMap.get(el) || new Map<string, string>();
      shown.set(attr, val);
      attrShownMap.set(el, shown);
      el.setAttribute(attr, val);
    };
    const attrTarget = (el: Element, attr: string): Target => {
      const map = attrTargets.get(el) || new Map<string, Target>();
      if (!map.has(attr)) {
        const target = { node: el, attr };
        map.set(attr, target);
        targets.add(target);
      }
      attrTargets.set(el, map);
      return map.get(attr)!;
    };
    const addPending = (key: string, target: Target) => {
      const set = pending.get(key) || new Set<Target>();
      set.add(target);
      pending.set(key, set);
    };
    const runAttr = (el: Element) => {
      if (!canTranslate(el)) return;
      ['aria-label', 'title', 'placeholder', 'alt'].forEach((attr) => {
        const cur = el.getAttribute(attr);
        if (cur === null) return;
        const base = attrBase(el, attr);
        if (protectedText(base)) return;
        if (code === 'en') {
          putAttr(el, attr, base, base);
          return;
        }
        const val = to[base] || cache[base];
        if (val) {
          putAttr(el, attr, base, val);
          return;
        }
        if (canBatchTranslate(el) && el.getClientRects().length) addPending(base, attrTarget(el, attr));
      });
    };
    const run = (node: Node) => {
      if (node.nodeType !== Node.TEXT_NODE || !node.parentElement) return;
      const el = node.parentElement;
      if (!canTranslate(el)) return;
      const text = node as Text;
      const base = baseOf(text);
      const a = trim(base);
      if (!a || protectedText(a.body) || (el.closest('.tabular-nums') && /\d/.test(a.body))) return;
      if (code === 'en') {
        put(text, base, a.body);
        return;
      }
      const val = to[a.body] || cache[a.body];
      if (val) {
        put(text, base, val);
        return;
      }
      if (canBatchTranslate(el) && el.getClientRects().length) {
        let target = textTargets.get(text);
        if (!target) {
          target = { node: text };
          textTargets.set(text, target);
          targets.add(target);
        }
        addPending(a.body, target);
      }
    };
    const walk = (root: Node, isNew = false) => {
      if (root.nodeType === Node.TEXT_NODE) {
        if (isNew) added.add(root as Text);
        run(root);
        return;
      }
      if (root.nodeType === Node.ELEMENT_NODE) runAttr(root as Element);
      const els = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
      let el: Node | null;
      while ((el = els.nextNode())) runAttr(el as Element);
      const tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = tree.nextNode())) {
        if (isNew) added.add(node as Text);
        run(node);
      }
    };
    const apply = (key: string, val: string, dest = pending.get(key)) => {
      cache[key] = val;
      dest?.forEach((target) => {
        if (!target.node.isConnected) return;
        if (target.attr) {
          const el = target.node as Element;
          const base = attrBase(el, target.attr);
          if (base === key) putAttr(el, target.attr, base, val);
          return;
        }
        const node = target.node as Text;
        const base = baseOf(node);
        if (trim(base)?.body === key) put(node, base, val);
      });
    };
    const translate = async () => {
      if (busy || dead || code === 'en' || pending.size === 0) return;
      busy = true;
      setIsTranslating(true);
      const jobs = new Map(pending);
      const vals = [...jobs.keys()];
      pending.clear();
      for (let i = 0; i < vals.length && !dead; i += 25) {
        const part = vals.slice(i, i + 25);
        const q = part.join('\n|||\n');
        try {
          const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(code)}&dt=t&q=${encodeURIComponent(q)}`;
          const res = await fetch(url, { signal: abort.signal });
          if (dead) break;
          if (!res.ok) continue;
          const data = await res.json() as [Array<[string, string]>];
          if (dead) break;
          const raw = data[0]?.map((x) => x[0]).join('') || '';
          const out = raw.split(/\s*\|\|\|\s*/);
          if (out.length === part.length) {
            part.forEach((key, idx) => apply(key, out[idx], jobs.get(key)));
            continue;
          }
          for (const key of part) {
            if (dead) break;
            const one = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(code)}&dt=t&q=${encodeURIComponent(key)}`;
            try {
              const r = await fetch(one, { signal: abort.signal });
              if (dead) break;
              if (!r.ok) continue;
              const d = await r.json() as [Array<[string, string]>];
              if (!dead && d[0]?.length) apply(key, d[0].map((x) => x[0]).join(''), jobs.get(key));
            } catch { }
          }
        } catch { }
      }
      putCache(code, cache);
      busy = false;
      if (!dead && pending.size) void translate();
      else if (!dead) setIsTranslating(false);
    };
    const queue = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void translate(), 120);
    };
    const abort = new AbortController();
    walk(body);
    if (code !== 'en') queue();
    const obs = new MutationObserver((items) => {
      items.forEach((item) => {
        if (item.type === 'characterData') {
          if (touched.has(item.target as Text)) touched.delete(item.target as Text);
          else run(item.target);
        }
        if (item.type === 'attributes') runAttr(item.target as Element);
        item.addedNodes.forEach((node) => walk(node, true));
      });
      if ((added.size || pending.size) && code !== 'en') queue();
      added.clear();
    });
    if (code !== 'en') obs.observe(body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title', 'placeholder', 'alt', 'data-ui-translate', 'data-user-content'] });
    return () => {
      dead = true;
      abort.abort();
      window.clearTimeout(timer);
      obs.disconnect();
      setIsTranslating(false);
      if (code === 'en') textNodes.forEach((node) => {
        const base = origMap.get(node);
        if (node.isConnected && base !== undefined && node.nodeValue !== base) node.nodeValue = base;
        shownMap.delete(node);
      });
      if (code === 'en') targets.forEach((target) => {
        if (!target.attr || !target.node.isConnected) return;
        const el = target.node as Element;
        const base = attrOrigMap.get(el)?.get(target.attr);
        if (base !== undefined && el.getAttribute(target.attr) !== base) el.setAttribute(target.attr, base);
        attrShownMap.get(el)?.delete(target.attr);
      });
      textNodes.forEach((node) => { if (!node.isConnected) textNodes.delete(node); });
      targets.forEach((target) => { if (!target.node.isConnected) targets.delete(target); });
    };
  }, [code]);

  const val = useMemo(() => ({ code, lang, setCode, size, setSize, contrast, setContrast, isTranslating }), [code, lang, size, contrast, isTranslating]);
  return <LanguageCtx.Provider value={val}>{children}<LanguageNotice /></LanguageCtx.Provider>;
};

export const useLanguage = () => {
  const val = useContext(LanguageCtx);
  if (!val) throw new Error('useLanguage must be used within LanguageProvider');
  return val;
};

export const LanguageNotice: React.FC = () => {
  const { code, lang, setCode } = useLanguage();
  if (code === 'en') return null;
  return (
    <div className="language-notice" role="status" aria-live="polite">
      <span>Viewing in {lang.englishName} ({lang.nativeName})</span>
      <span aria-hidden="true">•</span>
      <button type="button" onClick={() => setCode('en')}>Switch back to English</button>
    </div>
  );
};
