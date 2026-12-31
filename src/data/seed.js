/**
 * Data benih (seed) untuk mode lokal/offline dan sandbox Demo Mode.
 * Saat serverless GitHub aktif, data ini tidak dipakai sebagai sumber utama.
 * Setiap dokumen mengikuti skema:
 * { id, alias, quote, countryCode, countryName, createdAt }
 */
const SEED = [
  ['ID', 'Bintang Utara', 'Semoga tahun depan kita lebih berani memulai hal-hal yang selama ini hanya jadi rencana di kepala.', 3],
  ['US', 'Stargazer', 'May the new year bring quieter minds, louder laughter, and people who feel like home.', 5],
  ['JP', 'Haru', '新しい年が、みんなにとって温かい年になりますように。', 7],
  ['AU', 'Sydney Spark', "Here's to ocean swims, honest friendships, and a year that feels like sunlight.", 9],
  ['ID', 'Kopi Senja', 'Kesehatan untuk keluarga, rezeki yang tenang, dan hati yang tidak pernah kehabisan alasan untuk bersyukur.', 11],
  ['KR', 'Minji', '새해에는 모두가 원하는 일을 이루고 건강하길 바라요.', 14],
  ['GB', 'London Fog', 'May this year be gentler on our hearts and louder with laughter.', 17],
  ['SG', 'Lion City', 'May our little red dot stay safe, sunny, and full of second chances.', 19],
  ['JP', 'Yuki', '今年はもっと自分を好きになれる一年にしたいです。', 21],
  ['DE', 'Berlin Nights', 'Möge das neue Jahr mehr Leichtigkeit, Mut und gemeinsame Momente bringen.', 23],
  ['FR', 'Lumière', 'Que cette année soit douce pour nos cœurs et généreuse en beaux moments.', 26],
  ['ID', 'Rindu dari Jawa', 'Aku cuma ingin tahun depan lebih banyak tawa di rumah, lebih sedikit overthinking, dan lebih sering pulang.', 27],
  ['NL', 'Amsterdam Bikes', 'Op een jaar met meer zon, meer moed en minder haast.', 29],
  ['MY', 'Kuala Lumpur', 'Semoga tahun baru membawa ketenangan dan rezeki yang berlimpah untuk semua.', 31],
  ['US', 'Maya W.', 'Here is to fresh starts, second chances, and the courage to outgrow old fears.', 33],
  ['ES', 'Sofía', 'Que el nuevo año nos traiga salud, tiempo para los nuestros y sueños que se cumplen.', 36],
  ['BR', 'Brasil em Flor', 'Que o novo ano venha com saúde, axé e coragem para realizar nossos sonhos.', 38],
  ['IT', 'Giulia', 'Che il nuovo anno porti luce, salute e la forza di ricominciare ogni volta.', 41],
  ['ID', 'Langit Lombok', 'Semoga langkahku dimudahkan, mimpi-mimpiku dipertemukan dengan waktunya.', 44],
  ['IN', 'Ananya', 'May the new year bring peace to our homes and courage to our dreams.', 45],
  ['KR', 'Jun', '올해는 두려움보다 설렘이 더 많은 한 해가 되기를!', 47],
  ['TH', 'Ploy', 'ขอให้ปีใหม่นี้ใจดีกับเราทุกคน และมีความฝันที่ได้ลองทำ', 48],
  ['TR', 'Deniz', 'Yeni yılın kalbimize umut, evimize huzur getirmesini diliyorum.', 51],
  ['GB', 'Theo', "Here's to small steps, steady progress, and tea that is always warm.", 52],
  ['JP', 'Sora', '小さな幸せを大切に、一歩ずつ進んでいけますように。', 55],
  ['AE', 'Desert Moon', 'May the new year bring peace, health, and a heart that stays grateful.', 57],
  ['SG', 'Chai & Toast', 'Tahun baru, semoga tabungan bertambah dan drama berkurang.', 59],
  ['CA', 'Maple & Snow', 'Wishing for a year of warmth, patience, and long walks in the snow.', 62],
  ['AU', 'Melbourne Notes', 'May we all be a little kinder than necessary and a lot less afraid of starting over.', 64],
  ['MX', 'Ximena', 'Que el año nuevo nos encuentre más unidos y con el corazón lleno de esperanza.', 67],
  ['ID', 'Awan Kelabu', 'Belajar menerima yang tidak bisa diubah, dan berani mengubah yang masih bisa diperjuangkan.', 68],
  ['US', 'Noah in Boston', 'I hope we all find a little more patience for each other and a lot more room for kindness.', 71],
  ['DE', 'Lena', 'Ein Jahr voller kleiner Abenteuer und großer Herzenswünsche.', 72],
  ['SE', 'Norrsken', 'Må det nya året bjuda på mod, värme och drömmar som blir verklighet.', 74],
  ['MY', 'Pagi di Penang', 'Harapan saya sederhana: keluarga sihat, kerja lancar, hati tenang.', 76],
  ['NL', 'Lotte', 'Een nieuw jaar, een nieuw begin. Ik hoop dat we liefdevoller voor onszelf zijn.', 79],
  ['PL', 'Kraków', 'Niech nowy rok będzie spokojniejszy i pełen dobrych ludzi.', 81],
  ['ID', 'Penulis Malam', 'Semoga bukuku selesai, pembacanya ditemukan, dan aku tetap mencintai prosesnya.', 83],
  ['FR', 'Camille', 'Je souhaite plus de rires, moins de doutes, et le courage de dire oui aux nouvelles aventures.', 86],
  ['PT', 'Lisboa Azul', 'Que o novo ano seja um ano de mar tranquilo e escolhas corajosas.', 88],
  ['KR', 'Haneul', '소중한 사람들과 더 자주 웃으며 보내는 한 해가 되길.', 89],
  ['IN', 'Diya', 'नया साल हम सबके जीवन में खुशियाँ और सुकून लाए।', 91],
  ['JP', 'Kenji', '家族が健康で、笑顔の絶えない一年になりますように。', 92],
  ['ES', 'Madrid a medianoche', 'Brindo por un año más valiente, más tranquilo y lleno de abrazos largos.', 94],
  ['PH', 'Isla', 'Sana all matupad ang mga pangarap ngayong bagong taon.', 96],
  ['GB', 'Ava Writes', 'Wishing everyone a year of good health, good books, and good company.', 97],
  ['ID', 'Rumah Kecil', 'Untuk semua yang sedang berjuang diam-diam: tahun ini akan berpihak padamu.', 102],
  ['TH', 'Bangkok Breeze', 'May the coming year be full of warm meals, kind people, and steady hope.', 104],
  ['ZA', 'Cape Town', "Here's to a year of kinder mornings and braver choices.", 107],
  ['IT', 'Roma', 'Un anno di piccole gioie e grandi speranze.', 110],
  ['EG', 'Nour', 'كل سنة وأنتم بخير، أتمنى لكم عاماً مليئاً بالسلام والصحة.', 114],
  ['US', 'Solar Punk', 'New orbit, same bright star. Keep going, and be gentle with yourself.', 118],
  ['SA', 'Riyadh', 'نسأل الله أن يجعل العام الجديد مليئاً بالخير والطمأنينة.', 121],
  ['SG', 'Harbour Lights', 'Hoping for more time by the sea and less time worrying about things we cannot control.', 124],
  ['AU', 'Perth Sunset', 'A new year, a new chapter, and enough courage to turn the page.', 131],
  ['AR', 'Buenos Aires', 'Que el nuevo año nos traiga la calma que buscamos y la fuerza para seguir.', 133],
  ['BR', 'Rio Sunset', 'Mais abraços, menos pressa, e um ano inteiro para recomeçar.', 140],
];

// Nama negara kanonik dihitung sekali agar file ini tetap ringan di bundle.
const regionNames = typeof Intl !== 'undefined' && Intl.DisplayNames
  ? new Intl.DisplayNames(['id'], { type: 'region' })
  : null;

function countryName(code) {
  try {
    return regionNames?.of(code) || code;
  } catch {
    return code;
  }
}

/** Bangun dokumen seed dengan createdAt relatif terhadap `now`. */
export function createSeedWishes(now = new Date()) {
  const base = now instanceof Date ? now.getTime() : Number(now);
  return SEED.map(([countryCode, alias, quote, minutesAgo], index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    alias,
    quote,
    countryCode,
    countryName: countryName(countryCode),
    createdAt: new Date(base - minutesAgo * 60_000).toISOString(),
  }));
}

/** Versi deterministik untuk data/wishes.obf di repositori. */
export function createStaticSeedWishes() {
  return createSeedWishes(new Date('2026-12-31T01:00:00.000Z'));
}
