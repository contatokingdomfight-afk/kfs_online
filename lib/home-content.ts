/**
 * Conteúdo da Homepage — centralizado para i18n
 * Usar getHomeContent(locale) para obter textos.
 */

export type HomeLocale = "pt" | "en";

export const homeContent = {
  pt: {
    // Header
    headerCta: "Aula Experimental",
    headerModalidades: "Modalidades",
    headerTimer: "Timer",
    headerJudging: "Arbitragem",
    headerSignIn: "Entrar",
    navHowItWorks: "Como Funciona",
    navPlans: "Planos",
    navSchedule: "Horários",
    navFaq: "FAQ",
    navAbout: "Sobre",
    navMenuLabel: "Abrir menu",
    navMenuClose: "Fechar menu",
    navAriaLabel: "Navegação principal",

    // Hero
    // Versões anteriores do topo: DOCS/HOME_VERSOES.md
    heroEyebrow: "Treine com Propósito. Lute com Disciplina.",
    heroHeadline1: "Muay Thai e Jiu-Jitsu",
    heroHeadline2: "em Mem Martins, Sintra",
    heroSubheadline: "Primeira aula experimental gratuita, mesmo que nunca tenhas treinado. Turmas para iniciantes e avançados, e aulas Kids. Treino, disciplina e propósito — ao teu ritmo, desde o primeiro dia.",
    ctaStart: "Marcar aula experimental gratuita",
    ctaViewTrainings: "Ver planos",
    heroProofReviews: "5,0 · 38 avaliações no Google",
    heroProofPlace: "Algueirão-Mem Martins, Sintra",
    xmasTag: "Natal",
    xmasTitle: "Natal no Jiu-Jitsu: inscrição grátis",
    xmasText: "Inscreve-te em Jiu-Jitsu até 31 de dezembro e não pagas inscrição. Compra o teu kimono e a 1.ª mensalidade também é grátis. Vagas limitadas.",
    xmasTextShort: "Inscrição grátis até 31/12. Com kimono, a 1.ª mensalidade também.",
    xmasCta: "Garantir a minha vaga",
    janTag: "Janeiro",
    janTitle: "Os 10 primeiros ganham luvas de saco",
    janText: "Nunca treinaste? Inscreve-te em Muay Thai em janeiro e os 10 primeiros iniciantes levam um par de luvas de saco novo.",
    janTextShort: "Iniciantes em Muay Thai, inscrições em janeiro.",
    janCta: "Quero um dos 10 pares",
    whatsappLabel: "Dúvidas? WhatsApp",

    // Stats
    statsYears: "20+ anos",
    statsYearsLabel: "de experiência",
    statsStudents: "",
    statsStudentsLabel: "Comunidade em evolução",
    statsMethod: "Metodologia",
    statsMethodLabel: "estruturada",
    statsModalities: "Muay Thai, Jiu-Jitsu e Kids",

    // About
    aboutTitle: "Sobre a PM Team",
    missionTitle: "Missão",
    missionText: "Formar campeões dentro e fora do tatame, transformando vidas através da disciplina das artes marciais. Integramos tecnologia e ensino técnico de elite para criar lutadores e cidadãos de alta performance.",
    visionTitle: "Visão",
    visionText: "Tornar-nos a maior rede global de ensino marcial integrado, expandindo a metodologia Kingdom de Portugal para a Europa e Américas.",
    purposeTitle: "Propósito",
    purposeText: "Forjar guerreiros completos — corpo, mente e espírito. Guiados por integridade, honra e valores que transcendem o tatame.",

    // How it works
    howTitle: "Como Funciona",
    step1: "Escolha o seu plano",
    step1Desc: "Muay Thai, Jiu-Jitsu ou os dois — o que melhor se adapta a si.",
    step2: "Aceda à plataforma",
    step2Desc: "Calendário, check-in digital e acompanhamento de evolução.",
    step3: "Siga os treinos",
    step3Desc: "Aulas estruturadas por nível e modalidade.",
    step4: "Evolua constantemente",
    step4Desc: "Métricas, feedback do coach e progresso visível.",

    scheduleTitle: "Horários das aulas",
    scheduleEmptyDay: "Sem aulas",
    scheduleCta: "Marcar aula experimental",
    scheduleFootnote:
      "Horários de referência (aulas semanais). Alterações pontuais ou cancelamentos podem variar — confirma connosco.",
    scheduleNoClasses:
      "Brevemente publicamos os horários. Entre em contacto ou marque uma aula experimental.",
    tribeGalleryEyebrow: "Tribo Kingdom",
    tribeGalleryTitle: "Dentro dos treinos",

    // Plans (cards vêm da tabela Plan — ver lib/public-plans.ts)
    plansTitle: "Planos",
    planPer: "/mês",
    popular: "Mais Popular",
    planCta: "Começar",
    plansEmpty: "Planos em actualização — contacte-nos ou marque uma aula experimental.",
    planPriceOnRequest: "Sob consulta",
    planCtaOnRequest: "Falar com a secretaria",
    familyPlanHighlight: "Até 20% de desconto para toda a família",
    familyPlanNote: "Cada pessoa com o plano de referência que fizer sentido, e o desconto ajustado à tua situação. Fala connosco para simular o valor.",

    // YouTube Shorts
    youtubeShortsTitle: "PM Team em ação",
    youtubeShortsSubtitle: "Alguns momentos do nosso dia a dia no tatame.",

    symbolismTitle: "O significado do símbolo",
    symbolismSubtitle:
      "Explora cada elemento do nosso logótipo — passa o rato, foca com o teclado ou toca para ler o significado.",
    symbolismHint: "Escolhe um elemento à esquerda ou à direita (ou sobre o logótipo) para ver a explicação.",
    symbolismLogoAlt: "Emblema PM Team com octógono, coroa e lutador — áreas interactivas",
    symbolismOctagonTitle: "O octógono",
    symbolismOctagonBody:
      "Representa a arena da realidade: o ambiente de provação, proteção e foco onde o guerreiro se forja.",
    symbolismFighterTitle: "O lutador",
    symbolismFighterBody:
      "O lutador com o punho levantado significa vitória, mas também aprimoramento técnico, disciplina e auto-desenvolvimento.",
    symbolismColorsTitle: "Cores cromáticas",
    symbolismColorsBody:
      "Prata e vermelho transmitem solidez, disciplina, resiliência e durabilidade, com um ar moderno e sofisticado — corpo e mente forjados nos treinos, como metais.",
    symbolismCrownTitle: "A coroa",
    symbolismCrownBody:
      "Representa soberania e nobreza, e a mentalidade de campeão de quem treina para vencer.",
    symbolismBloodTitle: "Vermelho sangue",
    symbolismBloodBody:
      "Nas pontas da coroa e no nome «Kingdom», representa energia, paixão e agressividade controlada, e a vitalidade para o combate.",
    symbolismProphecyTitle: "Profecia",
    symbolismProphecyBody:
      "«E quando olharem, mesmo que não entendam, vão receber no espírito a profecia de que é pelo sangue do Cordeiro que podemos reinar com o Senhor — e nEle somos mais do que vencedores.»",

    // Why choose
    whyTitle: "Porquê a PM Team",
    why1: "Treinadores experientes",
    why1Desc: "Mestres certificados, anos de tatame.",
    why2: "Método estruturado",
    why2Desc: "Trilhas claras do iniciante ao avançado.",
    why4: "Comunidade forte",
    why4Desc: "Pertencimento e respeito ao templo.",
    why5: "Evolução real",
    why5Desc: "Métricas e acompanhamento do seu progresso.",

    // Testimonials — avaliações reais do Google (perfil "PM Team" no Google Maps)
    testimonialsTitle: "O que dizem os nossos alunos",
    testimonials: [
      {
        quote: "Excelente ambiente de treinamento. Ótimos professores e estrutura nova e atualizada. 🥊",
        name: "Dudu M.",
      },
      {
        quote: "Excelente experiência! Ambiente muito bem cuidado, atendimento atencioso e uma equipa extremamente profissional.",
        name: "Rodrigo M.",
      },
      {
        quote: "Escola de combate com profissionais e pessoas excelentes. Ambiente amigável e agradável com treinos de ponta.",
        name: "João B.",
      },
      {
        quote: "Ambiente agradável, professores atenciosos e profissionais! Um ótimo lugar para aprender, se exercitar e desestressar!",
        name: "Felipe B.",
      },
      {
        quote: "Professores incríveis e acolhedores. Ambiente familiar e tranquilo.",
        name: "Allana P.",
      },
      {
        quote: "Melhor lugar pra treino. Professores excelentes e espaço incrível.",
        name: "Kamila F.",
      },
      {
        quote: "Espaço bem equipado e agradável. Professores muito bons.",
        name: "Cátia H.",
      },
      {
        quote: "Excelentes professores, estrutura top demais. Super indico.",
        name: "Luiz Felipe L.",
      },
      {
        quote: "Profissionais excelentes e comprometidos, ótimo espaço!",
        name: "Alice M.",
      },
      {
        quote: "Espaço top, super recomendo — crianças e adultos, muito bom.",
        name: "Família Brother",
      },
    ],
    testimonialsGoogleCta: "Ver todas as avaliações no Google (5,0 ★ · 38 avaliações)",

    // FAQ
    faqTitle: "Perguntas frequentes",
    faqItems: [
      {
        q: "Preciso de experiência para começar?",
        a: "Não. Temos trilhas estruturadas do iniciante ao avançado — a metodologia Kingdom acompanha o teu ritmo desde o primeiro treino.",
      },
      {
        q: "Quais modalidades vocês têm?",
        a: "Muay Thai, Jiu-Jitsu e aulas Kids. Não temos boxe, kickboxing nem MMA como turmas próprias.",
      },
      {
        q: "Como funciona o plano família?",
        a: "Uma única mensalidade cobre todo o grupo, com desconto sobre a soma dos planos de cada pessoa. Fala com a secretaria para simular o valor para a tua família.",
      },
      {
        q: "A aula experimental é grátis?",
        a: "Sim — marca a tua aula experimental gratuita e conhece a metodologia sem compromisso.",
      },
      {
        q: "Há fidelização ou posso cancelar quando quiser?",
        a: "Não há fidelização obrigatória: podes pagar mês a mês. Quem escolher o compromisso de 6 meses paga menos por mês (por exemplo, 50 € em vez de 55 €), e esse compromisso renova sozinho por mais 6 meses — se não quiseres renovar, avisa-nos antes do fim.",
      },
      {
        q: "Tem aula para crianças?",
        a: "Sim, o plano Kids é dedicado às crianças, com metodologia própria para a idade.",
      },
    ],

    // CTA final
    ctaHeadline: "A sua transformação começa agora.",
    ctaSub: "Dê o primeiro passo. Aula experimental gratuita.",
    ctaButton: "Começar Agora",

    /** Faixa PWA na homepage — distribuição sem lojas de aplicativos */
    pwaBandTitle: "Plataforma no telemóvel",
    pwaBandSub:
      "Instale um atalho no ecrã inicial — aceda como numa app, com o mesmo login. Sem Google Play ou App Store.",

    // Social
    youtubeUrl: "https://www.youtube.com/@Kingdom_Fight",
    instagramUrl: "https://www.instagram.com/kingdomfightschool",

    // Founders
    foundersTitle: "Os Fundadores",
    foundersSubtitle: "Conheça quem criou a PM Team",
    foundersVideoTitle: "A história da PM Team",
    foundersVideoUrl: "https://www.youtube.com/embed/eQWUG9Q61c4?start=3",
    founder1Name: "Oséias Beu",
    founder1Role: "Co-fundador",
    founder1Image: "/founders/Oseias.png",
    founder1Bio: "Iniciou nas artes marciais ainda jovem, passando pelo Jiu-Jitsu, Boxe e Kickboxing até encontrar no Muay Thai sua principal paixão, onde conquistou o Prajied Preto pelo mestre Márcio Farah, no ginásio Crokodilos em São Paulo. É atleta e treinador de Boxe e Muay Thai. Além da trajetória no desporto de combate, atua como cientista de dados e atualmente é mestrando em Data Science pela NOVA IMS.",
    founder2Name: "Ícaro Bueno",
    founder2Role: "Co-fundador",
    founder2Image: "/founders/Icaro.png",
    founder2Bio: "Iniciou sua jornada nas artes marciais com Capoeira e Boxe e posteriormente passou a ensinar crianças em um projeto social, onde descobriu sua vocação para o ensino. Tornou-se professor de Muay Thai e encontrou sua maior realização em formar atletas, atuar no corner e transmitir princípios e valores através do esporte. Com mais de 20 anos de experiência, recebeu o Prajied Preto em Muay Thai, já desenvolveu diversos atletas que competiram em diferentes níveis.",

    // Footer
    footerLinks: "Links rápidos",
    footerAulaExp: "Aula Experimental",
    footerModalidades: "Modalidades",
    footerTimer: "Timer de rounds",
    footerJudging: "Arbitragem",
    footerSignIn: "Entrar",
    footerSignUp: "Criar conta",
    footerTerms: "Termos",
    footerPrivacy: "Privacidade",
    footerContact: "Contacto",
    footerAddressLabel: "Morada",
    footerPhoneLabel: "Telefone",
    footerDirections: "Como chegar",
    footerRights: "© PM Team. Todos os direitos reservados.",

    // Secção de localização nas páginas de modalidade
    modalidadeLocationTitle: "Onde fica a PM Team",

    // Arbitragem (homepage)
    arbitrationTitle: "Arbitragem na Kingdom",
    arbitrationSubtitle: "Do treino ao evento",
    arbitrationDesc:
      "Julgamento 10-Point Must para boxe e Muay Thai — critérios por round, sugestão automática de placar e ocorrências por atleta. Grátis no telemóvel, sem registo. Na plataforma da escola: vários juízes, histórico de combates e perfis de critérios personalizáveis por evento.",
    arbitrationFeature1: "Grátis e sem conta",
    arbitrationFeature1Desc: "Use em treinos, sparrings ou eventos informais — como o timer de rounds.",
    arbitrationFeature2: "Critérios por round",
    arbitrationFeature2Desc: "Avaliação 1–5 por canto, placar oficial 10-9 e registo de ocorrências.",
    arbitrationFeature3: "Eventos na plataforma",
    arbitrationFeature3Desc: "Múltiplos juízes, resultado oficial, histórico e critérios à medida do evento.",
    arbitrationCtaFree: "Experimentar arbitragem",
    arbitrationCtaPlatform: "Entrar na plataforma",
  },
  en: {
    headerCta: "Trial Class",
    headerModalidades: "Programs",
    headerTimer: "Timer",
    headerJudging: "Arbitration",
    headerSignIn: "Sign in",
    navHowItWorks: "How It Works",
    navPlans: "Plans",
    navSchedule: "Schedule",
    navFaq: "FAQ",
    navAbout: "About",
    navMenuLabel: "Open menu",
    navMenuClose: "Close menu",
    navAriaLabel: "Main navigation",

    heroEyebrow: "Train with Purpose. Fight with Discipline.",
    heroHeadline1: "Muay Thai and Jiu-Jitsu",
    heroHeadline2: "in Mem Martins, Sintra",
    heroSubheadline: "Your first trial class is free, even if you've never trained. Beginner and advanced classes, plus Kids classes. Training, discipline and purpose — at your own pace, from day one.",
    ctaStart: "Book a free trial class",
    ctaViewTrainings: "See plans",
    heroProofReviews: "5.0 · 38 reviews on Google",
    heroProofPlace: "Algueirão-Mem Martins, Sintra",
    xmasTag: "Christmas",
    xmasTitle: "Christmas Jiu-Jitsu: free sign-up",
    xmasText: "Sign up for Jiu-Jitsu by 31 December and pay no sign-up fee. Buy your gi and your first month is free too. Limited spots.",
    xmasTextShort: "Free sign-up until 31/12. With a gi, your first month too.",
    xmasCta: "Save my spot",
    janTag: "January",
    janTitle: "The first 10 get bag gloves",
    janText: "Never trained? Sign up for Muay Thai in January and the first 10 beginners get a brand-new pair of bag gloves.",
    janTextShort: "Muay Thai beginners, sign-ups in January.",
    janCta: "I want one of the 10 pairs",
    whatsappLabel: "Questions? WhatsApp",

    statsYears: "20+ years",
    statsYearsLabel: "of experience",
    statsStudents: "",
    statsStudentsLabel: "Community in evolution",
    statsMethod: "Structured",
    statsMethodLabel: "methodology",
    statsModalities: "Muay Thai, Jiu-Jitsu and Kids",

    aboutTitle: "About PM Team",
    missionTitle: "Mission",
    missionText: "To train champions inside and outside the ring, transforming lives through the discipline of martial arts. We integrate technology and elite technical training to create fighters and high-performance citizens.",
    visionTitle: "Vision",
    visionText: "To become the largest global network of integrated martial arts education, expanding the Kingdom methodology from Portugal to Europe and the Americas.",
    purposeTitle: "Purpose",
    purposeText: "To forge complete warriors — body, mind and spirit. Guided by integrity, honour and values that transcend the mat.",

    howTitle: "How It Works",
    step1: "Choose your plan",
    step1Desc: "Muay Thai, Jiu-Jitsu or both — whatever suits you best.",
    step2: "Access the platform",
    step2Desc: "Calendar, digital check-in and evolution tracking.",
    step3: "Follow the workouts",
    step3Desc: "Structured classes by level and modality.",
    step4: "Evolve constantly",
    step4Desc: "Metrics, coach feedback and visible progress.",

    scheduleTitle: "Class schedule",
    scheduleEmptyDay: "No classes",
    scheduleCta: "Book a trial class",
    scheduleFootnote:
      "Reference times (weekly classes). One-off changes or cancellations may vary — please confirm with us.",
    scheduleNoClasses: "We will publish schedules soon. Get in touch or book a trial class.",
    tribeGalleryEyebrow: "Kingdom Tribe",
    tribeGalleryTitle: "Inside our training",

    plansTitle: "Plans",
    planPer: "/month",
    popular: "Most Popular",
    planCta: "Start",
    plansEmpty: "Plans are being updated — contact us or book a trial class.",
    planPriceOnRequest: "Custom pricing",
    planCtaOnRequest: "Talk to our team",
    familyPlanHighlight: "Up to 20% off for the whole family",
    familyPlanNote: "Each person matched to the plan that fits them, with the discount tailored to your situation. Talk to us to work out your price.",

    youtubeShortsTitle: "PM Team in action",
    youtubeShortsSubtitle: "Some moments from our day on the mat.",

    symbolismTitle: "What the symbol means",
    symbolismSubtitle:
      "Explore each part of our logo — hover, focus with the keyboard, or tap to read the meaning.",
    symbolismHint: "Pick an element on the left or right (or on the logo) to see the explanation.",
    symbolismLogoAlt: "PM Team emblem with octagon, crown and fighter — interactive areas",
    symbolismOctagonTitle: "The octagon",
    symbolismOctagonBody:
      "It represents the arena of reality: the place of trial, protection and focus where the warrior is forged.",
    symbolismFighterTitle: "The fighter",
    symbolismFighterBody:
      "The fighter with a raised fist means victory — and also technical growth, discipline and self-development.",
    symbolismColorsTitle: "Chromatic colours",
    symbolismColorsBody:
      "Silver and red convey solidity, discipline, resilience and durability, with a modern, sophisticated feel — body and mind forged in training like metal.",
    symbolismCrownTitle: "The crown",
    symbolismCrownBody:
      "It stands for sovereignty and nobility, and the champion mindset of those who train to win.",
    symbolismBloodTitle: "Blood red",
    symbolismBloodBody:
      "On the crown tips and in the word «Kingdom», it represents energy, passion and controlled aggression — vitality for combat.",
    symbolismProphecyTitle: "Prophecy",
    symbolismProphecyBody:
      "«When they look, even if they do not understand, they will receive in spirit the prophecy that it is by the Lamb’s blood that we can reign with the Lord — and in Him we are more than conquerors.»",

    whyTitle: "Why PM Team",
    why1: "Experienced trainers",
    why1Desc: "Certified masters, years on the mat.",
    why2: "Structured method",
    why2Desc: "Clear paths from beginner to advanced.",
    why4: "Strong community",
    why4Desc: "Belonging and respect for the temple.",
    why5: "Real evolution",
    why5Desc: "Metrics and tracking of your progress.",

    testimonialsTitle: "What our students say",
    testimonials: [
      {
        quote: "Excellent training environment. Great instructors and a brand new, upgraded facility. 🥊",
        name: "Dudu M.",
      },
      {
        quote: "Excellent experience! A very well-kept space, attentive service and an extremely professional team.",
        name: "Rodrigo M.",
      },
      {
        quote: "A combat school with excellent professionals and people. A friendly, welcoming atmosphere with top-level training.",
        name: "João B.",
      },
      {
        quote: "A pleasant atmosphere, attentive and professional instructors! A great place to learn, work out and de-stress!",
        name: "Felipe B.",
      },
      {
        quote: "Incredible, welcoming instructors. A family-like, calm atmosphere.",
        name: "Allana P.",
      },
      {
        quote: "Best place to train. Excellent instructors and an amazing space.",
        name: "Kamila F.",
      },
      {
        quote: "A well-equipped, pleasant space. Very good instructors.",
        name: "Cátia H.",
      },
      {
        quote: "Excellent instructors, top-notch facility. Highly recommend.",
        name: "Luiz Felipe L.",
      },
      {
        quote: "Excellent, committed professionals, great space!",
        name: "Alice M.",
      },
      {
        quote: "Great space, highly recommend — for kids and adults alike.",
        name: "Família Brother",
      },
    ],
    testimonialsGoogleCta: "See all reviews on Google (5.0 ★ · 38 reviews)",

    faqTitle: "Frequently asked questions",
    faqItems: [
      {
        q: "Do I need experience to start?",
        a: "No. We have structured paths from beginner to advanced — the Kingdom methodology matches your pace from the very first class.",
      },
      {
        q: "What modalities do you offer?",
        a: "Muay Thai, Jiu-Jitsu and Kids classes. We don't run boxing, kickboxing or MMA classes.",
      },
      {
        q: "How does the family plan work?",
        a: "One single monthly payment covers the whole group, with a discount over the sum of each person's plan. Talk to our team to work out your family's price.",
      },
      {
        q: "Is the trial class free?",
        a: "Yes — book your free trial class and experience the methodology with no commitment.",
      },
      {
        q: "Is there a minimum commitment, or can I cancel anytime?",
        a: "No mandatory commitment: you can pay month to month. If you choose the 6-month commitment you pay less per month (e.g. €50 instead of €55), and it renews automatically for another 6 months — let us know before it ends if you don't want to renew.",
      },
      {
        q: "Do you have classes for kids?",
        a: "Yes, the Kids plan is dedicated to children, with an age-appropriate methodology.",
      },
    ],

    ctaHeadline: "Your transformation starts now.",
    ctaSub: "Take the first step. Free trial class.",
    ctaButton: "Start Now",

    pwaBandTitle: "Platform on your phone",
    pwaBandSub:
      "Add a shortcut to your home screen — open like an app with the same login. No Google Play or App Store required.",

    youtubeUrl: "https://www.youtube.com/@Kingdom_Fight",
    instagramUrl: "https://www.instagram.com/kingdomfightschool",

    foundersTitle: "The Founders",
    foundersSubtitle: "Meet the people who created PM Team",
    foundersVideoTitle: "The PM Team story",
    foundersVideoUrl: "https://www.youtube.com/embed/eQWUG9Q61c4?start=3",
    founder1Name: "Oséias Beu",
    founder1Role: "Co-founder",
    founder1Image: "/founders/Oseias.png",
    founder1Bio: "Started martial arts young, training in Jiu-Jitsu, Boxing and Kickboxing before finding his main passion in Muay Thai, where he earned the Black Prajied under master Márcio Farah at Crokodilos gym in São Paulo. He is an athlete and coach in Boxing and Muay Thai. Beyond combat sports, he works as a data scientist and is currently an MSc student in Data Science at NOVA IMS.",
    founder2Name: "Ícaro Bueno",
    founder2Role: "Co-founder",
    founder2Image: "/founders/Icaro.png",
    founder2Bio: "Started his martial arts journey with Capoeira and Boxing, then began teaching children in a social project where he discovered his vocation for teaching. He became a Muay Thai instructor and found his greatest fulfilment in developing athletes, working the corner and passing on principles and values through sport. With over 20 years of experience, he received the Black Prajied in Muay Thai and has developed many athletes who have competed at different levels.",

    footerLinks: "Quick links",
    footerAulaExp: "Trial Class",
    footerModalidades: "Programs",
    footerTimer: "Round timer",
    footerJudging: "Arbitration",
    footerSignIn: "Sign in",
    footerSignUp: "Create account",
    footerTerms: "Terms",
    footerPrivacy: "Privacy",
    footerContact: "Contact",
    footerAddressLabel: "Address",
    footerPhoneLabel: "Phone",
    footerDirections: "Get directions",
    footerRights: "© PM Team. All rights reserved.",

    // Location section on modality pages
    modalidadeLocationTitle: "Where to find PM Team",

    arbitrationTitle: "Arbitration at Kingdom",
    arbitrationSubtitle: "From training to event day",
    arbitrationDesc:
      "10-Point Must scoring for boxing and Muay Thai — criteria per round, automatic score suggestions and per-athlete incidents. Free on your phone, no sign-up. On the school platform: multiple judges, fight history and custom criteria profiles per event.",
    arbitrationFeature1: "Free, no account",
    arbitrationFeature1Desc: "Use in training, sparring or informal events — like the round timer.",
    arbitrationFeature2: "Criteria per round",
    arbitrationFeature2Desc: "1–5 per corner, official 10-9 scorecard and incident tracking.",
    arbitrationFeature3: "Full events on platform",
    arbitrationFeature3Desc: "Multiple judges, official results, history and tailored criteria sets.",
    arbitrationCtaFree: "Try arbitration",
    arbitrationCtaPlatform: "Sign in to platform",
  },
} as const;

export function getHomeContent(locale: HomeLocale) {
  return homeContent[locale] ?? homeContent.pt;
}

/** Conteúdo da homepage para um locale (PT ou EN) — mesmas chaves em ambos. */
export type HomeContent = (typeof homeContent)[HomeLocale];
