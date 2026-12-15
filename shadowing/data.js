// 教材データ
const LEVELS = {
  beginner:     { label: '初級', cefr: 'A1–A2', color: '#22a06b' },
  intermediate: { label: '中級', cefr: 'B1–B2', color: '#2f6fed' },
  advanced:     { label: '上級', cefr: 'C1',    color: '#8a3ffc' },
};

// YouTube動画（レベル別）。区間(A-B)を指定し、聞こえた英文を入力して採点します。
const VIDEOS = [
  // 初級
  { id: 'FcjFR2NZUF4', level: 'beginner', title: 'Meeting Someone for the First Time', topic: '初対面のあいさつ' },
  { id: 'xLMDUUO8gTs', level: 'beginner', title: 'How to Introduce Yourself – Nice to Meet You', topic: '自己紹介' },
  { id: 'EbKOQY6104E', level: 'beginner', title: 'Office Meeting Conversation in Simple English', topic: '社内ミーティング' },
  { id: '0agRx7U2ZW8', level: 'beginner', title: 'Business Partner A1 – 1.4.1', topic: '職場の会話（A1）' },
  { id: 'T_7A4cKOslc', level: 'beginner', title: 'Business Partner A2 – 1.4.1', topic: '職場の会話（A2）' },
  { id: 'DnjL9lZ9TpQ', level: 'beginner', title: 'Business Partner A2 – 5.4.1', topic: '顧客対応（A2）' },
  // 中級
  { id: 'Zu5M4iiEJao', level: 'intermediate', title: 'Business Partner B1 – 1.1.1', topic: '職場の会話（B1）' },
  { id: 'GZ7HHYsE2_0', level: 'intermediate', title: 'Business Partner B1+ – 4.3.2', topic: '職場の会話（B1+）' },
  { id: 'pRrNHvBCk4Q', level: 'intermediate', title: 'Business Partner B2 – 1.1.1', topic: '職場の会話（B2）' },
  { id: 'z-8o9sp8YIA', level: 'intermediate', title: 'ESL Business Meeting Conversation', topic: '会議' },
  { id: 'UHCgzff8X3U', level: 'intermediate', title: 'Business English Conversation – Marketing Meeting', topic: 'マーケティング会議' },
  { id: 'AMm7S8dsecY', level: 'intermediate', title: 'Speaking Sample – Topic: Business', topic: 'ビジネスを語る' },
  // 上級
  { id: '5kyA8qGUIao', level: 'advanced', title: 'Practice Shadowing a Business Presentation', topic: 'プレゼンテーション' },
  { id: 'ILDn6RNUVY0', level: 'advanced', title: 'English for Sales', topic: '営業・セールス' },
  { id: 'Kh-AKQCo_Es', level: 'advanced', title: 'Negotiation in English', topic: '交渉' },
  { id: 'jKMtNbnZnC8', level: 'advanced', title: 'Presentation Phrases – Introductions & Transitions', topic: 'プレゼンの導入・展開' },
  { id: 'rrJAB80z4-E', level: 'advanced', title: 'Business English: Divided by a Common Language', topic: '英米ビジネス英語の違い' },
];

// 例文（TTS音声で手本を再生し、採点します）
const PHRASES = [
  // 初級
  { level: 'beginner', cat: 'あいさつ', en: "Nice to meet you. I'm from the sales team.", ja: 'はじめまして。営業チームの者です。' },
  { level: 'beginner', cat: 'あいさつ', en: 'Thank you for your time today.', ja: '本日はお時間をいただきありがとうございます。' },
  { level: 'beginner', cat: '電話', en: 'Could you hold on a moment, please?', ja: '少々お待ちいただけますか。' },
  { level: 'beginner', cat: '電話', en: "I'm sorry, he is in a meeting right now.", ja: '申し訳ありません、彼は今会議中です。' },
  { level: 'beginner', cat: 'メール', en: 'Please find the attached file.', ja: '添付ファイルをご確認ください。' },
  { level: 'beginner', cat: '会議', en: "Let's get started.", ja: 'では始めましょう。' },
  { level: 'beginner', cat: '会議', en: 'Could you say that again, please?', ja: 'もう一度言っていただけますか。' },
  { level: 'beginner', cat: '予定', en: 'Are you available next Tuesday afternoon?', ja: '来週火曜日の午後はご都合いかがですか。' },
  { level: 'beginner', cat: '接客', en: 'Welcome. How may I help you today?', ja: 'いらっしゃいませ。本日はどのようなご用件でしょうか。' },
  { level: 'beginner', cat: '接客', en: 'Please let me know if you have any questions.', ja: 'ご質問があればお知らせください。' },
  { level: 'beginner', cat: '社内', en: "I'll send you the report by Friday.", ja: '金曜日までにレポートをお送りします。' },
  { level: 'beginner', cat: '社内', en: 'Can I ask you a quick question?', ja: 'ちょっと質問してもいいですか。' },
  // 中級
  { level: 'intermediate', cat: '会議', en: "I'd like to go over the agenda for today's meeting.", ja: '本日の会議の議題を確認したいと思います。' },
  { level: 'intermediate', cat: '会議', en: "That's a good point, but I see it a little differently.", ja: '良い指摘ですが、私は少し違う見方をしています。' },
  { level: 'intermediate', cat: '会議', en: 'Sorry to interrupt, but could I add something here?', ja: '話の途中ですみませんが、ここで補足してもいいですか。' },
  { level: 'intermediate', cat: '進捗', en: "We're a little behind schedule, but we should catch up by next week.", ja: '少し予定より遅れていますが、来週までには追いつくはずです。' },
  { level: 'intermediate', cat: '進捗', en: 'Could you give me a quick update on the project?', ja: 'プロジェクトの進捗を簡単に教えてもらえますか。' },
  { level: 'intermediate', cat: 'メール', en: "I'm writing to follow up on our conversation last week.", ja: '先週のお話の件でご連絡しております。' },
  { level: 'intermediate', cat: '依頼', en: 'Would it be possible to move the deadline to the end of the month?', ja: '締め切りを月末に延ばすことは可能でしょうか。' },
  { level: 'intermediate', cat: '営業', en: 'Our package offers great value for families who travel every year.', ja: '当社のパッケージは毎年旅行するご家族にとって大変お得です。' },
  { level: 'intermediate', cat: '営業', en: 'Let me walk you through the main benefits of our membership.', ja: 'メンバーシップの主なメリットをご説明させてください。' },
  { level: 'intermediate', cat: '接客', en: 'I completely understand your concern, and I will look into it right away.', ja: 'ご懸念はごもっともです。すぐに確認いたします。' },
  { level: 'intermediate', cat: '電話', en: "I'm calling to confirm your reservation for this weekend.", ja: '今週末のご予約の確認でお電話いたしました。' },
  { level: 'intermediate', cat: '社内', en: 'I was wondering if you could help me with this spreadsheet.', ja: 'このスプレッドシートを手伝っていただけないかと思いまして。' },
  // 上級
  { level: 'advanced', cat: 'プレゼン', en: "Today, I'd like to walk you through our strategy for the next fiscal year.", ja: '本日は来年度の戦略についてご説明いたします。' },
  { level: 'advanced', cat: 'プレゼン', en: 'As you can see from this chart, revenue has grown steadily over the past three quarters.', ja: 'このグラフからわかるように、売上は過去3四半期で着実に伸びています。' },
  { level: 'advanced', cat: 'プレゼン', en: "That brings me to my final point, which is how we're going to measure success.", ja: '最後のポイントは、成功をどう測定するかという点です。' },
  { level: 'advanced', cat: '交渉', en: "We'd be willing to consider a longer contract if you could offer a more competitive price.", ja: 'より競争力のある価格をご提示いただければ、長期契約も検討いたします。' },
  { level: 'advanced', cat: '交渉', en: "I'm afraid that's not something we can agree to at this stage.", ja: '残念ながら、現段階ではその条件には同意いたしかねます。' },
  { level: 'advanced', cat: '交渉', en: 'Is there any flexibility on the payment terms?', ja: '支払条件に柔軟性はありますか。' },
  { level: 'advanced', cat: '会議', en: "Let's take a step back and look at the bigger picture before we make a decision.", ja: '決定する前に、一歩引いて全体像を見てみましょう。' },
  { level: 'advanced', cat: '会議', en: "To be honest, I have some reservations about the timeline we're proposing.", ja: '正直なところ、提案しているスケジュールには少し懸念があります。' },
  { level: 'advanced', cat: '営業', en: 'Owning a vacation home gives you the flexibility to create lasting memories with the people you love.', ja: '別荘を所有することで、大切な人と思い出を作る柔軟性が得られます。' },
  { level: 'advanced', cat: '営業', en: "Based on what you've told me, I think this option would suit your lifestyle best.", ja: 'お伺いした内容からすると、このプランが最もお客様のライフスタイルに合うと思います。' },
  { level: 'advanced', cat: 'マネジメント', en: "I really appreciate everyone's hard work, and I'd like to share some feedback on how we can improve.", ja: '皆さんの努力に感謝しています。改善点についてフィードバックを共有させてください。' },
  { level: 'advanced', cat: 'マネジメント', en: 'Going forward, we need to prioritize customer satisfaction over short-term sales targets.', ja: '今後は短期的な売上目標より顧客満足度を優先する必要があります。' },
];
PHRASES.forEach((p, i) => (p.id = 'p' + i));
