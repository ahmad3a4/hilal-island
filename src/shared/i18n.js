'use strict';
// The interface in English and Arabic, for both the app and its pages. The English text is the key:
// tr('Close') gives "Close" or "إغلاق". A text without a translation stays in English.
// `npm run test:language` finds the ones that are missing, or no longer used.
(function shared(root) {
  const AR = {
    // the top bar
    Music: 'الموسيقى',
    Sound: 'الصوت',
    Downloads: 'التنزيلات',
    Prayer: 'الصلاة',
    Azkar: 'الأذكار',
    System: 'النظام',
    Settings: 'الإعدادات',
    Azan: 'الأذان',
    Downloading: 'جارٍ التنزيل',
    Playing: 'قيد التشغيل',
    'Prayer soon': 'اقتربت الصلاة',
    'In a call': 'في مكالمة',
    Idle: 'جاهز',
    'Second activity': 'النشاط الثاني',

    // units and short words
    '{n}m': '{n} د',
    '{n}s': '{n} ث',
    '{h}h {m}m': '{h} س {m} د',
    '{d}d {h}h': '{d} ي {h} س',
    '{n} min': '{n} د',
    '1h': 'ساعة',
    '1.5h': 'ساعة ونصف',
    None: 'بدون',
    Off: 'إيقاف',
    Full: 'كامل',
    Short: 'قصير',
    Same: 'نفسه',
    Allow: 'سماح',
    Change: 'تغيير',
    Close: 'إغلاق',
    Cancel: 'إلغاء',
    Stop: 'إيقاف',
    Reset: 'إعادة ضبط',
    Show: 'عرض',
    Hide: 'إخفاء',
    Less: 'أقل',
    More: 'أكثر',
    Open: 'فتح',
    Today: 'اليوم',
    'of {n}': 'من {n}',
    '{a} of {b}': '{a} من {b}',

    // music
    'Nothing playing': 'لا شيء يعمل الآن',
    'Play something in Spotify, YouTube or any media app. It shows up here, and it pauses by itself when the azan starts.':
      'شغّل شيئًا في سبوتيفاي أو يوتيوب أو أي تطبيق وسائط فيظهر هنا، ويتوقف وحده عند بدء الأذان.',
    Paused: 'متوقف مؤقتًا',
    'Unknown title': 'عنوان غير معروف',
    'Show the lyrics here and on the small island? Hilal finds them by sending the name of the song and the artist to lrclib.net, a free lyrics site.': 'هل تريد إظهار الكلمات هنا وعلى الجزيرة الصغيرة؟ يبحث هلال عنها بإرسال اسم الأغنية والفنان إلى lrclib.net، وهو موقع مجاني للكلمات.',
    'Not now': 'ليس الآن',
    'Lyrics are off for {app}. Turning them on also sends the titles of videos and other things you play in browsers and other apps.': 'الكلمات متوقفة في {app}. تشغيلها يرسل أيضًا عناوين الفيديوهات وغيرها مما تشغّله في المتصفحات والتطبيقات الأخرى.',
    'Turn on': 'تشغيل',
    "This doesn't look like a song, so Hilal didn't look for lyrics.": 'لا يبدو هذا أغنية، لذلك لم يبحث هلال عن كلمات.',
    'No lyrics found for this song': 'لم يُعثر على كلمات لهذه الأغنية',
    'This one has no words': 'هذه المقطوعة بلا كلمات',
    "The lyrics site can't be reached right now": 'لا يمكن الوصول إلى موقع الكلمات الآن',
    'Looking for the lyrics...': 'جارٍ البحث عن الكلمات...',
    'No times for this version, so scroll along yourself': 'لا توجد أوقات لهذه النسخة، فمرّر بنفسك',
    'Lyrics from {site}': 'الكلمات من {site}',
    Media: 'وسائط',
    Previous: 'السابق',
    Next: 'التالي',
    Pause: 'إيقاف مؤقت',
    Play: 'تشغيل',

    // downloads
    '{n} downloads': 'التنزيلات: {n}',
    '{n} downloading': 'جارٍ تنزيل {n}',
    '{n} finished': 'المكتملة: {n}',
    'Clear finished': 'مسح المكتملة',
    'Open folder': 'فتح المجلد',
    'Paste a link to download...': 'الصق رابطًا لتنزيله...',
    Download: 'تنزيل',
    FILE: 'ملف',
    '{time} left': 'بقي {time}',
    'in {browser}': 'في {browser}',
    '{n} connections': 'الاتصالات: {n}',
    browser: 'المتصفح',
    'Finishing...': 'جارٍ الإنهاء...',
    'Waiting for a free slot...': 'في انتظار دوره...',
    Resume: 'استئناف',
    'paused in {browser}': 'متوقف مؤقتًا في {browser}',
    'Download failed': 'فشل التنزيل',
    'Try again': 'إعادة المحاولة',
    'Start again': 'البدء من جديد',
    Remove: 'إزالة',
    Canceled: 'أُلغي',
    Done: 'اكتمل',
    'Show in folder': 'عرض في المجلد',
    'Remove from list': 'إزالة من القائمة',
    'Preparing download...': 'جارٍ تجهيز التنزيل...',
    'No downloads yet': 'لا تنزيلات بعد',
    'Paste a link above. Copy a file link anywhere and the island offers to download it. Downloads from Chrome, Edge and Firefox show up here too.':
      'الصق رابطًا في الأعلى، أو انسخ رابط ملف من أي مكان فتعرض الجزيرة تنزيله. وتظهر هنا أيضًا تنزيلات كروم وإيدج وفايرفوكس.',
    'Download complete': 'اكتمل التنزيل',
    'Download failed: {name}': 'فشل تنزيل {name}',
    Retry: 'إعادة المحاولة',
    Dismiss: 'تجاهل',
    'Download this file?': 'هل تريد تنزيل هذا الملف؟',
    "Couldn't start the download": 'تعذّر بدء التنزيل',

    // prayer
    'Calculating prayer times...': 'جارٍ حساب المواقيت...',
    'Where are you?': 'أين أنت؟',
    'Prayer times and the azan start once you choose your city.': 'تبدأ المواقيت والأذان بعد اختيار مدينتك.',
    'Choose your city': 'اختر مدينتك',
    'Change location': 'تغيير الموقع',
    'Azan alerts on/off': 'تشغيل تنبيهات الأذان أو إيقافها',
    'Music paused': 'أُوقفت الموسيقى مؤقتًا',
    '{n} apps paused': 'تطبيقات أُوقفت مؤقتًا: {n}',

    // azkar
    Another: 'غيرها',
    'Pop up': 'على الجزيرة',
    'Show it as a pop-up': 'عرضها على الجزيرة',
    'Tap to count': 'اضغط للعدّ',
    'Pop up every': 'تظهر كل',
    'Pause for 1 hour': 'إيقاف لمدة ساعة',
    'Reminders paused for an hour': 'توقفت التذكيرات لمدة ساعة',
    'They come back by themselves': 'وستعود وحدها',

    // sound
    Volume: 'مستوى الصوت',
    Everything: 'كل الأصوات',
    'App volume': 'صوت التطبيق',
    'Call volume': 'صوت المكالمة',
    'It goes back to normal after': 'تعود كما كانت بعدها',
    Brightness: 'السطوع',
    'Built-in screen': 'الشاشة المدمجة',
    Monitor: 'الشاشة',
    Speakers: 'مكبرات الصوت',
    'System sounds': 'أصوات النظام',
    Mute: 'كتم',
    Unmute: 'إلغاء الكتم',
    Muted: 'مكتوم',
    'No sound output': 'لا يوجد مخرج صوت',
    'Connect speakers or headphones and they show up here.': 'وصّل مكبرات صوت أو سماعة لتظهر هنا.',
    'Looking for apps...': 'جارٍ البحث عن التطبيقات...',
    'No app is using sound right now.': 'لا يستخدم أي تطبيق الصوت الآن.',
    'Mic muted': 'الميكروفون مكتوم',
    'Mic on': 'الميكروفون يعمل',
    'Microphone muted': 'الميكروفون مكتوم',
    'Microphone on': 'الميكروفون يعمل',
    'Caps Lock on': 'Caps Lock مفعّل',
    'Caps Lock off': 'Caps Lock متوقف',

    // the mute shortcut
    'Press the keys you want. Esc cancels': 'اضغط المفاتيح التي تريدها، أو Esc للإلغاء',
    'That shortcut is used by another app. Choose another one': 'يستخدم تطبيق آخر هذا الاختصار. اختر غيره',
    'Mutes your microphone in every app at once, even in games': 'يكتم الميكروفون في كل التطبيقات معًا، حتى في الألعاب',
    'Waiting for keys...': 'في انتظار المفاتيح...',
    "That key can't be used. Try another": 'لا يمكن استخدام هذا المفتاح. جرّب غيره',
    'Hold two of Ctrl, Alt and Shift with {key}, like {example}': 'اضغط مع {key} مفتاحين من Ctrl وAlt وShift، مثل {example}',
    'Alt + F4 closes windows. Try another': 'يُغلق Alt + F4 النوافذ. جرّب غيره',
    '{keys} is used by another app. Try another': 'يستخدم تطبيق آخر {keys}. جرّب غيره',
    "That shortcut can't be used. Try another": 'لا يمكن استخدام هذا الاختصار. جرّب غيره',

    // the System tab
    CPU: 'المعالج',
    Memory: 'الذاكرة',
    GPU: 'كرت الشاشة',
    Network: 'الشبكة',
    Storage: 'التخزين',
    Devices: 'الأجهزة',
    'Play time': 'وقت اللعب',
    '{cpu} · {n} threads': '{cpu} · المسارات: {n}',
    '↑ {rate} up': 'رفع ↑ {rate}',
    'Up {time}': 'يعمل منذ {time}',
    'Local disk': 'قرص محلي',
    '{free} free of {total}': 'المتاح {free} من {total}',
    'Looking at your drives...': 'جارٍ قراءة الأقراص...',
    'Reading your PC...': 'جارٍ قراءة بيانات جهازك...',
    'CPU, memory, GPU, network and drives show up here.': 'هنا يظهر المعالج والذاكرة وكرت الشاشة والشبكة والأقراص.',
    'Not connected': 'غير متصل',
    Connected: 'متصل',
    today: 'اليوم',
    'this week': 'هذا الأسبوع',
    'Today {time}': 'اليوم {time}',
    'The app in front': 'التطبيق المفتوح',
    "{app} isn't drawing frames right now": 'لا يعرض {app} إطارات الآن',
    'Checking...': 'جارٍ التحقق...',
    'Almost done: sign out of Windows and back in, and FPS starts working': 'بقيت خطوة: سجّل الخروج من ويندوز ثم ادخل مجددًا ليعمل عدّاد الإطارات',
    'Windows needs your OK once to count frames, like Game Bar does (asks for admin, then a sign-out)':
      'يحتاج ويندوز إلى موافقتك مرة واحدة لعدّ الإطارات، مثل Game Bar (يطلب صلاحية المسؤول ثم تسجيل الخروج)',
    "FPS isn't available on this PC ({reason})": 'عدّاد الإطارات غير متاح على هذا الجهاز ({reason})',
    unknown: 'السبب غير معروف',
    'Waiting for Windows...': 'في انتظار ويندوز...',
    'Almost done': 'بقيت خطوة واحدة',
    'Sign out of Windows and back in, and FPS starts working.': 'سجّل الخروج من ويندوز ثم ادخل مجددًا ليعمل عدّاد الإطارات.',
    "FPS couldn't be turned on": 'تعذّر تشغيل عدّاد الإطارات',
    'Windows refused the change. Try again, or run Hilal as an administrator once.': 'رفض ويندوز التغيير. حاول مجددًا، أو شغّل هلال كمسؤول مرة واحدة.',

    // devices
    'Bluetooth device': 'جهاز بلوتوث',
    '{name} connected': 'اتصل {name}',
    'Battery {n}%': 'البطارية {n}%',
    'Battery {n}%, charging': 'البطارية {n}%، قيد الشحن',
    '{name}: battery low': '{name}: البطارية منخفضة',
    '{n}% left': 'بقي {n}%',

    // Settings: language
    'Automatic uses the language of Windows': 'التلقائي يستخدم لغة ويندوز',
    Automatic: 'تلقائي',

    // Settings: appearance
    Appearance: 'المظهر',
    Theme: 'السمة',
    'Light when Windows is light, black when it is dark': 'فاتحة حين يكون ويندوز فاتحًا، وسوداء حين يكون داكنًا',
    Black: 'أسود',
    Graphite: 'رمادي داكن',
    'Night blue': 'كحلي',
    Emerald: 'زمردي',
    Plum: 'أرجواني',
    'Glass (see-through)': 'زجاجي (شفاف)',
    Light: 'فاتح',
    Transparency: 'الشفافية',
    'More shows more of what is behind the island, but is harder to read': 'كلما زادت ظهر ما خلف الجزيرة أكثر، لكن القراءة تصبح أصعب',
    Color: 'اللون',
    Gold: 'ذهبي',
    Green: 'أخضر',
    Blue: 'أزرق',
    Purple: 'بنفسجي',
    Pink: 'وردي',
    Orange: 'برتقالي',
    'Island pet': 'رفيق الجزيرة',
    'Sleeps on the island, dances to your music and runs when your PC works hard': 'ينام على الجزيرة، ويرقص على موسيقاك، ويركض حين يعمل جهازك بجهد',
    Mishmish: 'مشمش',
    Kiwi: 'كيوي',

    // Settings: location and prayer times
    'Location & prayer times': 'الموقع ومواقيت الصلاة',
    City: 'المدينة',
    Detect: 'تحديد تلقائي',
    'Detecting...': 'جارٍ التحديد...',
    "Couldn't find your location": 'تعذّر تحديد موقعك',
    Coordinates: 'الإحداثيات',
    'Latitude and longitude in degrees': 'خط العرض وخط الطول بالدرجات',
    'Calculation method': 'طريقة الحساب',
    'Picked automatically from your city; change it if your mosque differs': 'تُختار تلقائيًا حسب مدينتك، ويمكنك تغييرها إذا اختلف مسجدك',
    'Asr time': 'وقت العصر',
    'Hanafi starts Asr later': 'يدخل وقت العصر عند الحنفية متأخرًا',
    Standard: 'الجمهور',
    Hanafi: 'الحنفية',
    'Hijri date': 'التاريخ الهجري',
    'Shift it if your country sighted the moon a day earlier or later': 'قدّمه أو أخّره إذا ثبتت الرؤية في بلدك قبل يوم أو بعده',
    'Time format': 'تنسيق الوقت',
    '12-hour': '12 ساعة',
    '24-hour': '24 ساعة',
    'Fine-tune times': 'ضبط المواقيت',
    'Add or remove minutes to match your local mosque': 'زد دقائق أو أنقصها لتوافق مسجدك',
    Adjust: 'ضبط',
    'Prayer times and the azan start once you choose.': 'تبدأ المواقيت والأذان بعد اختيارك.',
    'Search cities (English or Arabic)': 'ابحث عن مدينة (بالعربية أو الإنجليزية)',
    'No city found. Use Detect, or pick a nearby city and fine-tune the times.': 'لم نجد هذه المدينة. استخدم التحديد التلقائي، أو اختر مدينة قريبة واضبط المواقيت.',

    // Settings: azan
    'Azan alerts': 'تنبيهات الأذان',
    'Play the azan and show it on the island at prayer time': 'رفع الأذان وعرضه على الجزيرة عند دخول وقت الصلاة',
    Voice: 'صوت الأذان',
    'Voice {n}': 'صوت {n}',
    'Choose a recording, or your own file': 'اختر تسجيلًا، أو ملفًا من عندك',
    'My file...': 'ملفي...',
    Listen: 'استماع',
    'Fajr voice': 'أذان الفجر',
    'Many people prefer a different azan for Fajr': 'يفضّل كثيرون أذانًا مختلفًا للفجر',
    Length: 'المدة',
    'Short plays the first 30 seconds': '«قصير» يشغّل أول 30 ثانية',
    Chime: 'نغمة',
    Silent: 'صامت',
    'Heads-up before azan': 'تنبيه قبل الأذان',
    'A reminder and countdown before each prayer': 'تذكير وعدّ تنازلي قبل كل صلاة',
    Prayers: 'الصلوات',
    'Turn the azan on or off per prayer': 'شغّل الأذان أو أوقفه لكل صلاة',
    'Pause music at azan': 'إيقاف الموسيقى عند الأذان',
    'Pauses Spotify, YouTube and other media apps': 'يوقف سبوتيفاي ويوتيوب وغيرهما من تطبيقات الوسائط',
    'Mute other apps too': 'كتم التطبيقات الأخرى أيضًا',
    'For apps that cannot be paused (games, some players); unmuted when the azan ends':
      'للتطبيقات التي لا تقبل الإيقاف (الألعاب وبعض المشغّلات)، ويعود صوتها بعد الأذان',
    'Resume music afterwards': 'استئناف الموسيقى بعده',
    'Off by default, so you can go and pray': 'متوقف في الأصل، لتقوم إلى الصلاة',
    'Dua after azan': 'دعاء ما بعد الأذان',
    'Shows the dua after the azan finishes': 'يعرض الدعاء بعد انتهاء الأذان',
    'Try it': 'تجربة',
    'Plays the azan now with these settings': 'يرفع الأذان الآن بهذه الإعدادات',
    'Test azan': 'تجربة الأذان',

    // Settings: Ramadan
    Ramadan: 'رمضان',
    'Ramadan mode': 'وضع رمضان',
    'Counts down to iftar and to the end of suhoor. It turns on by itself in Ramadan': 'عدّ تنازلي للإفطار ولنهاية السحور، ويعمل تلقائيًا في رمضان',
    'Countdown all day': 'العدّ طوال اليوم',
    'On the closed island. When off, it shows once Maghrib or Fajr is the next prayer':
      'على الجزيرة المغلقة. وعند إيقافه يظهر حين تكون الصلاة القادمة المغرب أو الفجر',
    'Suhoor reminder': 'تذكير السحور',
    'A pop-up before Fajr, when suhoor ends': 'تنبيه قبل الفجر، حين ينتهي السحور',
    "In Hilal's calendar, Ramadan starts on {date}. If your country starts a day earlier or later, change <b>Hijri date</b> above.":
      'بحسب تقويم هلال يبدأ رمضان يوم {date}. إذا كان في بلدك قبل ذلك بيوم أو بعده فغيّر <b>التاريخ الهجري</b> أعلاه.',
    "In Hilal's calendar, Ramadan started on {date}. If your country starts a day earlier or later, change <b>Hijri date</b> above.":
      'بحسب تقويم هلال بدأ رمضان يوم {date}. إذا كان في بلدك قبل ذلك بيوم أو بعده فغيّر <b>التاريخ الهجري</b> أعلاه.',

    // Settings: ayat and azkar
    'Ayat & azkar': 'الآيات والأذكار',
    'Pop-up reminders': 'التذكيرات',
    'A verse, dhikr or dua appears on the island now and then': 'تظهر آية أو ذكر أو دعاء على الجزيرة بين حين وآخر',
    Every: 'كل',
    'Stays on screen for': 'مدة بقائها على الشاشة',
    'Hover over it to keep it open while you read': 'ضع المؤشر فوقها لتبقى مفتوحة وأنت تقرأ',
    'Quiet in fullscreen': 'الهدوء في ملء الشاشة',
    'No pop-ups while you watch or play in fullscreen': 'لا تذكيرات وأنت تشاهد أو تلعب بملء الشاشة',
    'Show one now': 'عرض واحدة الآن',
    'Quran text: Tanzil Uthmani (verbatim). Azkar from the authentic Sunnah collections.':
      'نص القرآن من مشروع تنزيل بالرسم العثماني كما هو، والأذكار من كتب السنة الصحيحة.',

    // Settings: downloads
    'Save to': 'مكان الحفظ',
    'Connections per file': 'الاتصالات لكل ملف',
    'More connections are usually faster': 'زيادتها تسرّع التنزيل غالبًا',
    'Downloads at once': 'التنزيلات في وقت واحد',
    'Show browser downloads': 'عرض تنزيلات المتصفح',
    'Chrome, Edge and Firefox downloads appear on the island': 'تظهر تنزيلات كروم وإيدج وفايرفوكس على الجزيرة',
    'Offer to download copied links': 'عرض تنزيل الروابط المنسوخة',
    'Copy a link to a file and the island asks to download it': 'انسخ رابط ملف فتسألك الجزيرة هل تنزّله',

    // Settings: sound and display, keyboard, microphone
    'Sound & display': 'الصوت والشاشة',
    Lyrics: 'كلمات الأغاني',
    'Show lyrics': 'إظهار الكلمات',
    'Hilal finds them by sending the name of the song and the artist to lrclib.net, a free lyrics site': 'يبحث هلال عنها بإرسال اسم الأغنية والفنان إلى lrclib.net، وهو موقع مجاني للكلمات',
    'On the small island': 'على الجزيرة الصغيرة',
    'The line being sung, in place of the title': 'السطر الذي يُغنّى الآن بدلًا من العنوان',
    'Browsers and other apps too': 'المتصفحات والتطبيقات الأخرى أيضًا',
    'For songs on YouTube. It also sends the titles of videos and other things you play there': 'لأغاني YouTube. يرسل أيضًا عناوين الفيديوهات وغيرها مما تشغّله هناك',
    'Volume pop-up': 'مؤشر الصوت',
    'The island shows the volume when you press the volume keys, instead of the Windows pop-up':
      'تعرض الجزيرة مستوى الصوت عند ضغط مفاتيح الصوت، بدلًا من مؤشر ويندوز',
    'Scroll to change the volume': 'تغيير الصوت بعجلة الفأرة',
    'Scroll on the island; hold Shift to change the screen brightness': 'مرّر فوق الجزيرة، واضغط Shift معها لتغيير سطوع الشاشة',
    Calls: 'المكالمات',
    'Show calls on the island': 'إظهار المكالمات على الجزيرة',
    'Discord, Teams, Zoom and others: the time, mute and volume. Hilal only sees which app uses the microphone':
      'Discord وTeams وZoom وغيرها: المدة والكتم والصوت. يرى هلال فقط أي تطبيق يستخدم الميكروفون',
    'Quieter music in calls': 'موسيقى أهدأ في المكالمات',
    'Lowers the app that plays, and gives its volume back after': 'يخفض صوت التطبيق الذي يشغّلها، ثم يعيده بعد المكالمة',
    Keyboard: 'لوحة المفاتيح',
    'Typing language': 'لغة الكتابة',
    'A short pop-up when you switch language, like Arabic and English': 'تنبيه قصير عند تبديل اللغة، كالعربية والإنجليزية',
    'Caps Lock': 'مفتاح Caps Lock',
    'A short pop-up when Caps Lock turns on or off': 'تنبيه قصير عند تشغيله أو إيقافه',
    Microphone: 'الميكروفون',
    'Mute shortcut': 'اختصار الكتم',
    'Default microphone': 'الميكروفون الافتراضي',
    'No microphone found': 'لا يوجد ميكروفون',
    'Sound when it changes': 'صوت عند التغيير',
    'A short tone for muted and unmuted': 'نغمة قصيرة عند الكتم وعند إلغائه',
    'Show over games while muted': 'إظهار الكتم فوق الألعاب',
    'A small red mic in the corner of fullscreen games': 'ميكروفون أحمر صغير في زاوية الألعاب بملء الشاشة',

    // Settings: system and devices
    'Show on the island': 'العرض على الجزيرة',
    'CPU use and GPU temperature (or memory) next to what the island shows': 'استخدام المعالج وحرارة كرت الشاشة (أو الذاكرة) بجانب ما تعرضه الجزيرة',
    'FPS in games': 'عدّاد الإطارات في الألعاب',
    'Where the FPS shows while a fullscreen game is in front: a corner, or inside the island': 'مكان ظهوره في الألعاب بملء الشاشة: في زاوية، أو داخل الجزيرة',
    'In the island': 'في الجزيرة',
    'Top left': 'أعلى اليسار',
    'Top right': 'أعلى اليمين',
    'FPS counter': 'عدّاد الإطارات',
    'Bluetooth devices': 'أجهزة البلوتوث',
    'Show when a device connects': 'إظهار الجهاز عند اتصاله',
    'Your headphones or controller and their battery, for a few seconds': 'سماعتك أو يد التحكم مع بطاريتها، لبضع ثوانٍ',
    'Warn when a battery is low': 'تنبيه عند انخفاض البطارية',
    'Once at 20% and again at 10%': 'مرة عند 20% وأخرى عند 10%',

    // Settings: general
    General: 'عام',
    'Start with Windows': 'التشغيل مع ويندوز',
    'Turn it on or off in Task Manager → Startup apps': 'شغّله أو أوقفه من إدارة المهام ← تطبيقات بدء التشغيل',
    'Hide in fullscreen apps': 'الإخفاء في ملء الشاشة',
    'Gets out of the way of games and videos (the azan still shows)': 'تختفي الجزيرة أثناء الألعاب والفيديو (ويبقى الأذان ظاهرًا)',
    Position: 'الموضع',
    'Locked. Turn off Lock position to move it': 'مقفل. أوقف «قفل الموضع» لتحريكها',
    'Drag the island up or down, or set it here': 'اسحب الجزيرة لأعلى أو لأسفل، أو اضبطها هنا',
    'Lock position': 'قفل الموضع',
    "Keeps the island where it is, so it can't be dragged by accident": 'تبقى الجزيرة مكانها، فلا تُسحب بالخطأ',
    'Hide the island': 'إخفاء الجزيرة',
    'Bring it back from the tray icon': 'أعِدها من أيقونة هلال بجانب الساعة',
    Updates: 'التحديثات',
    'The Microsoft Store keeps Hilal up to date': 'يتولّى متجر مايكروسوفت تحديث هلال',
    'Check for updates automatically': 'البحث عن التحديثات تلقائيًا',
    'Once a day, Hilal asks GitHub if there is a new version (nothing else is sent)': 'يسأل هلال موقع GitHub مرة في اليوم عن إصدار جديد (ولا يرسل شيئًا آخر)',
    Quit: 'إنهاء',

    // updates
    'Hilal {v}': 'هلال {v}',
    'Downloading {v}... {n}%': 'جارٍ تنزيل {v}... {n}%',
    'Version {v} is available': 'الإصدار {v} متاح',
    'You have the latest version': 'لديك أحدث إصدار',
    'Update to {v}': 'التحديث إلى {v}',
    'Check now': 'تحقق الآن',
    'Hilal {v} is available': 'هلال {v} متاح',
    'Update now, or later from Settings': 'حدّث الآن، أو لاحقًا من الإعدادات',
    Update: 'تحديث',

    // the tray icon and Windows dialogs
    'Show the island': 'إظهار الجزيرة',
    'Show a verse or dhikr now': 'عرض آية أو ذكر الآن',
    'Pause reminders for 1 hour': 'إيقاف التذكيرات لمدة ساعة',
    'Test the azan': 'تجربة الأذان',
    'Stop the azan': 'إيقاف الأذان',
    'Quit Hilal': 'إنهاء هلال',
    'Choose a Fajr azan sound': 'اختر صوت أذان الفجر',
    'Choose an azan sound': 'اختر صوت الأذان',
    Audio: 'ملفات صوتية',
    'Save downloads to': 'حفظ التنزيلات في',
  };

  // What the app says when something goes wrong. It keeps these in English (they are also written
  // to its log and its list of downloads); trError() translates them where they are shown.
  const ERRORS = {
    "The server says this file doesn't exist ({status}). The link has probably expired: copy it again from the website.":
      'يقول الخادم إن هذا الملف غير موجود ({status}). الأرجح أن الرابط انتهت صلاحيته: انسخه مجددًا من الموقع.',
    'The server refused the download ({status}). The link may need you to be signed in on that site, or it has expired.':
      'رفض الخادم التنزيل ({status}). قد يتطلب الرابط تسجيل الدخول إلى الموقع، أو انتهت صلاحيته.',
    'The server is busy ({status}). Try again in a minute.': 'الخادم مشغول ({status}). حاول مجددًا بعد دقيقة.',
    'The server had a problem ({status}). Try again later.': 'حدثت مشكلة في الخادم ({status}). حاول لاحقًا.',
    'The server replied {status}': 'ردّ الخادم بالرمز {status}',
    "Can't reach the server - check your internet": 'تعذّر الوصول إلى الخادم. تحقق من اتصالك بالإنترنت',
    'The connection was lost': 'انقطع الاتصال',
    'The connection closed early': 'انقطع الاتصال قبل اكتمال التنزيل',
    'The disk is full': 'القرص ممتلئ',
    'No permission to save in that folder': 'لا إذن بالحفظ في هذا المجلد',
    'The site has a security certificate problem': 'في شهادة أمان الموقع مشكلة',
    'The file on the server has changed since this download started. Press retry to download the new one.':
      'تغيّر الملف على الخادم منذ بدء التنزيل. اضغط إعادة المحاولة لتنزيل الجديد.',
    'The server stopped supporting resume. Press retry to start over.': 'لم يعد الخادم يدعم الاستئناف. اضغط إعادة المحاولة للبدء من جديد.',
    'This link opens a web page, not a file. On that page, right-click the download button, choose "Copy link address", and paste that link here.':
      'يفتح هذا الرابط صفحة ويب لا ملفًا. انقر في تلك الصفحة بالزر الأيمن على زر التنزيل، واختر «نسخ عنوان الرابط»، ثم الصقه هنا.',
    'Some downloaded data is missing': 'جزء من البيانات المنزّلة مفقود',
    'That does not look like a link': 'لا يبدو هذا رابطًا',
    'Only http and https links can be downloaded': 'يمكن تنزيل روابط http وhttps فقط',
    "Couldn't reach GitHub. Check your internet and try again": 'تعذّر الوصول إلى GitHub. تحقق من اتصالك بالإنترنت وحاول مجددًا',
    'GitHub answered {status}': 'ردّ GitHub بالرمز {status}',
    'GitHub did not answer': 'لم يردّ GitHub',
    'This release has no SHA-256 to check the download against. Get it from the release page instead':
      'لا يحوي هذا الإصدار رمز SHA-256 للتحقق من التنزيل. نزّله من صفحة الإصدار بدلًا من ذلك',
    "The download doesn't match the release (SHA-256), so it wasn't opened": 'لا يطابق الملف المنزّل الإصدار (SHA-256)، لذلك لم يُفتح',
    'The Microsoft Store updates Hilal': 'يتولّى متجر مايكروسوفت تحديث هلال',
    'Already downloading': 'التنزيل جارٍ بالفعل',
    'No new version': 'لا يوجد إصدار جديد',
    'Location access is off. Turn it on in Settings > Privacy & security > Location.':
      'الوصول إلى الموقع متوقف. شغّله من إعدادات ويندوز: الخصوصية والأمان، ثم الموقع.',
    'helper not running': 'مساعد هلال لا يعمل',
    'locate: no reply': 'لم يردّ ويندوز على طلب الموقع',
  };

  let language = 'en';
  // Marks around a value keep it in one piece inside Arabic text, which runs the other way.
  const fill = (text, vars) => (vars
    ? text.replace(/\{(\w+)\}/g, (whole, k) => (k in vars ? (language === 'ar' ? `\u2068${vars[k]}\u2069` : String(vars[k])) : whole))
    : text);

  const I18N = {
    AR,
    ERRORS,
    get language() { return language; },
    use(lang) { language = lang === 'ar' ? 'ar' : 'en'; },
    /** 'en' or 'ar', from the setting ('auto', 'en' or 'ar') and the language of Windows. */
    resolve(setting, windows) {
      if (setting === 'en' || setting === 'ar') return setting;
      return /^ar\b/i.test(windows || '') ? 'ar' : 'en';
    },
    tr: (text, vars) => fill(language === 'ar' && Object.hasOwn(AR, text) ? AR[text] : text, vars),
    trError(message) {
      const text = String(message || '');
      if (language !== 'ar') return text;
      if (Object.hasOwn(ERRORS, text)) return ERRORS[text];
      for (const [key, ar] of Object.entries(ERRORS)) {
        if (!key.includes('{status}')) continue;
        const pattern = key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{status}', '(\\d+)');
        const m = new RegExp(`^${pattern}$`).exec(text);
        if (m) return fill(ar, { status: m[1] });
      }
      return text; // something from Windows or the network itself
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = I18N;
  else Object.assign(root, { I18N, tr: I18N.tr, trError: I18N.trError });
}(typeof window === 'undefined' ? globalThis : window));
