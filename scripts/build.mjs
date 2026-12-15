import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const site = JSON.parse(await readFile(path.join(root, "data/site.json"), "utf8"));
const menu = JSON.parse(await readFile(path.join(root, "data/menu.json"), "utf8"));
const images = JSON.parse(await readFile(path.join(root, "data/images.json"), "utf8"));

const origin = String(site.siteUrl || "").replace(/\/+$/, "");
if (!/^https:\/\/[^/]+$/.test(origin)) {
  throw new Error("data/site.json siteUrl must be an https origin with no path, for example https://example.com");
}

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(
  (day) => `https://schema.org/${day}`,
);

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function jsonLd(data) {
  return JSON.stringify(data, null, 2).replaceAll("<", "\\u003c");
}

function findItem(id) {
  for (const section of menu.sections) {
    const item = section.items.find((entry) => entry.id === id);
    if (item) return item;
  }
  throw new Error(`Missing menu item: ${id}`);
}

function formatPrice(item, lang) {
  if (item.price_krw === 0) return lang === "ko" ? item.price_label_ko : item.price_label_en;
  const grouped = String(item.price_krw).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return lang === "ko" ? `${grouped}원` : `₩${grouped}`;
}

function formatWeight(item, lang) {
  if (item.weight_g == null) return "";
  if (item.composition_ko) return lang === "ko" ? `총 ${item.weight_g}g` : `${item.weight_g}g total`;
  return `${item.weight_g}g`;
}

function shortEn() {
  return site.nameEn.replace(/ Suwon Jeongja$/, "");
}

function koClock(hhmm) {
  const [hourText, minuteText] = hhmm.split(":");
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const period = hour < 12 ? "오전" : "오후";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const text = minute === 0 ? `${period} ${hour12}시` : `${period} ${hour12}시 ${minute}분`;
  return { period, hour12, minute, text };
}

function hoursAnswer(lang) {
  const hours = site.hours;
  if (lang === "en") {
    return `We are open every day from ${hours.opens} to ${hours.closes} (Korea time). There is a break from ${hours.breakStart} to ${hours.breakEnd}, and the last order is at ${hours.lastOrder}.`;
  }
  const open = koClock(hours.opens);
  const close = koClock(hours.closes);
  const breakStart = koClock(hours.breakStart);
  const breakEnd = koClock(hours.breakEnd);
  const last = koClock(hours.lastOrder);
  const breakEndText =
    breakStart.period === breakEnd.period
      ? `${breakEnd.hour12}시${breakEnd.minute ? ` ${breakEnd.minute}분` : ""}`
      : breakEnd.text;
  return `매일 ${open.text}부터 ${close.text}까지 엽니다. ${breakStart.text}부터 ${breakEndText}까지는 휴게시간이고, 마지막 주문은 ${last.text}입니다.`;
}

function faqs(lang) {
  const jeyuk = findItem("jeyuk");
  const osam = findItem("osam");
  if (lang === "ko") {
    return [
      ["주차는 무료인가요?", "네. 건물 뒤편과 한 건물 건너, 주차장 두 곳 모두 무료이고 이용 시간 제한이 없습니다."],
      ["영업시간은 어떻게 되나요?", hoursAnswer("ko")],
      ["단체석이 있나요?", `있습니다. ${site.groupSeating.styleKo} 단체석으로, ${site.groupSeating.min}–${site.groupSeating.max}명이 앉을 수 있습니다. 긴 테이블과 홀 좌석이 있습니다. 예약은 네이버 예약으로 신청하시거나 전화로 문의해 주세요.`],
      ["영어 메뉴가 있나요?", "이 홈페이지에서 메뉴와 안내를 영어로도 보실 수 있습니다. 매장에 인쇄된 영어 메뉴가 있는지는 직원에게 물어봐 주세요."],
      ["한우 1++ No.9는 무엇인가요?", "한국 소고기 육질 등급에서 1++는 가장 높은 등급이고, No.9는 마블링(근내지방) 점수입니다. 숯향기본가 메뉴판의 한우는 1++ No.9로 표기되어 있습니다."],
      [
        "평일 점심도 있나요?",
        `네. 평일 11:30–13:40에 ${jeyuk.name_ko}(${formatPrice(jeyuk, "ko")})과 ${osam.name_ko}(${formatPrice(osam, "ko")})을 냅니다. 2인 이상부터 주문할 수 있고, 주말과 공휴일에는 점심 정식을 운영하지 않습니다.`,
      ],
      ["예약할 수 있나요?", "네이버 예약으로 신청하시거나, 전화로 문의해 주세요."],
      ["반려동물과 함께 갈 수 있나요?", "반려동물 동반은 불가합니다."],
    ];
  }
  return [
    ["Is parking free?", "Yes. Both lots — behind the building and one building over — are free, and there is no time limit."],
    ["What are your hours?", hoursAnswer("en")],
    ["Do you have group seating?", `Yes. Group seating is ${site.groupSeating.styleEn} for ${site.groupSeating.min}–${site.groupSeating.max} people, with long tables in the dining hall. Please use Naver Booking or call before you visit.`],
    ["Do you have an English menu?", "This website has the menu and visitor information in English. Please ask the staff whether a printed English menu is available in the restaurant."],
    [
      "What is 1++ No.9?",
      `In Korea’s official beef grading, 1++ is the highest quality grade, and No.9 is the marbling score. The Hanwoo beef on ${site.nameEn}’s printed menu is listed as 1++ No.9.`,
    ],
    [
      "Do you serve lunch?",
      `Yes, on weekdays from 11:30 to 13:40. The lunch sets are spicy stir-fried pork (${formatPrice(jeyuk, "en")}) and squid with pork-belly bulgogi (${formatPrice(osam, "en")}). Please order for at least two people. These lunch sets are not served on weekends or public holidays.`,
    ],
    ["Can I make a reservation?", "You can request a table through Naver Booking, or call us."],
    ["May I bring a pet?", "Pets are not allowed."],
  ];
}

const meta = {
  ko: {
    title: `${site.nameKo} | 숯불구이 한 상 전문`,
    description:
      "수원 정자동 숯향기본가입니다. 한우 1++ No.9와 72시간 숙성 한돈 양념갈비를 숯불에 구워 한 상으로 냅니다. 주차 두 곳 모두 무료, 단체석·쌈채소 셀프바가 있습니다.",
  },
  en: {
    title: `${site.nameEn} | Charcoal-grill Korean BBQ, served as a full table`,
    description:
      "Charcoal-grill Korean barbecue in Jeongja-dong, Suwon. Hanwoo beef graded 1++ No.9 and 72-hour marinated pork galbi, served as a full table. Two free parking lots and group seating.",
  },
};

function pageUrl(lang) {
  return lang === "ko" ? `${origin}/` : `${origin}/en/`;
}

function imgTag(image, lang, { lazy = true, priority = false } = {}) {
  const alt = image[lang === "ko" ? "alt_ko" : "alt_en"];
  const parts = [
    `width="${image.width}"`,
    `height="${image.height}"`,
    `alt="${esc(alt)}"`,
    `decoding="async"`,
  ];
  if (priority) {
    parts.unshift(
      `src="/images/01_storefront-800.webp"`,
      `srcset="/images/01_storefront-800.webp 800w, /images/${image.file} 1600w"`,
      `sizes="(min-width: 960px) 48vw, 100vw"`,
    );
    parts.push(`fetchpriority="high"`);
  } else {
    parts.unshift(`src="/images/${image.file}"`);
    if (lazy) parts.push(`loading="lazy"`);
  }
  return `<img ${parts.join(" ")}>`;
}

function figure(image, lang) {
  const caption = image[lang === "ko" ? "caption_ko" : "caption_en"];
  const captionHtml = caption ? `<figcaption>${esc(caption)}</figcaption>` : "";
  return `<figure class="frame">${imgTag(image, lang)}${captionHtml}</figure>`;
}

function ext(href, label, lang) {
  const hidden = lang === "ko" ? "새 창에서 열림" : "opens in a new tab";
  return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}<span class="visually-hidden"> (${hidden})</span></a>`;
}

function dish(item, lang, heading) {
  const name = item[lang === "ko" ? "name_ko" : "name_en"];
  const desc = item[lang === "ko" ? "desc_ko" : "desc_en"];
  const composition = item[lang === "ko" ? "composition_ko" : "composition_en"];
  const weight = formatWeight(item, lang);
  const priceLabel = lang === "ko" ? "가격" : "Price";
  const weightLabel = lang === "ko" ? "중량" : "Weight";
  const tag =
    item.signature === true
      ? `<p class="tag">${lang === "ko" ? "대표 메뉴" : "House signature"}</p>`
      : "";
  const weightHtml = weight
    ? `<p class="meta"><span class="visually-hidden">${weightLabel} </span>${esc(weight)}</p>`
    : "";
  const compositionHtml = composition ? `<p class="composition">${esc(composition)}</p>` : "";
  return `<article class="dish" id="${esc(item.id)}">
          ${tag}
          <div class="dish-top">
            <${heading}>${esc(name)}</${heading}>
            <p class="price"><span class="visually-hidden">${priceLabel} </span>${esc(formatPrice(item, lang))}</p>
          </div>
          ${weightHtml}
          ${compositionHtml}
          <p>${esc(desc)}</p>
        </article>`;
}

function menuItemLd(item, lang) {
  const node = {
    "@type": "MenuItem",
    name: item[lang === "ko" ? "name_ko" : "name_en"],
    description: item[lang === "ko" ? "desc_ko" : "desc_en"],
    offers: {
      "@type": "Offer",
      price: String(item.price_krw),
      priceCurrency: "KRW",
    },
  };
  if (item.price_krw === 0) node.offers.description = formatPrice(item, lang);
  if (item.weight_g != null) {
    node.additionalProperty = {
      "@type": "PropertyValue",
      name: lang === "ko" ? "중량" : "weight",
      value: item.weight_g,
      unitText: "g",
    };
  }
  return node;
}

const sectionIntro = {
  ko: {
    sets: "한우와 한돈을 한 상에 구성한 세트입니다.",
    lunch:
      "평일 11:30–13:40에 점심 정식을 냅니다. 2인 이상 주문하실 수 있고, 주말과 공휴일에는 운영하지 않습니다. 홍국쌀밥을 곁들이며, 쌈채소는 셀프코너를 이용하시면 됩니다.",
    menu: "가격과 중량은 실물 메뉴판 기준입니다. 방문 전에 한 번 더 확인해 주세요.",
  },
  en: {
    sets: "These sets put Hanwoo and (except for the all-beef set) Handon pork on one table.",
    lunch:
      "Lunch sets are served on weekdays from 11:30 to 13:40. Please order for at least two people. Lunch sets are not served on weekends or public holidays. They come with hongguk (red-yeast) rice; ssam vegetables are at the self-serve bar.",
    menu: "Prices and weights follow the printed menu. Please double-check when you visit.",
  },
};

function structuredData(lang) {
  const url = pageUrl(lang);
  const hours = site.hours;
  const phone = site.phones.primary.display;
  const landline = site.phones.secondary.display;
  const photoList = Object.values(images)
    .filter((image) => image && image.file)
    .map((image) => `${origin}/images/${image.file}`);
  const menuLd = {
    "@type": "Menu",
    "@id": `${url}#menu`,
    name: lang === "ko" ? `${site.nameKo} 메뉴` : `${site.nameEn} menu`,
    inLanguage: lang,
    url: `${url}#menu`,
    hasMenuSection: menu.sections.map((section) => {
      let description;
      if (section.id === "sets") description = sectionIntro[lang].sets;
      if (section.id === "lunch") description = sectionIntro[lang].lunch;
      if (section.intro_ko || section.intro_en) {
        description = section[lang === "ko" ? "intro_ko" : "intro_en"];
      }
      return {
        "@type": "MenuSection",
        name: section[lang === "ko" ? "name_ko" : "name_en"],
        ...(description ? { description } : {}),
        hasMenuItem: section.items.map((item) => menuItemLd(item, lang)),
      };
    }),
  };
  const graph = [
    {
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      url: `${origin}/`,
      name: site.nameKo,
      alternateName: site.nameEn,
      inLanguage: ["ko", "en"],
      publisher: { "@id": `${origin}/#restaurant` },
    },
    {
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: meta[lang].title,
      description: meta[lang].description,
      inLanguage: lang,
      isPartOf: { "@id": `${origin}/#website` },
      about: { "@id": `${origin}/#restaurant` },
      primaryImageOfPage: `${origin}/images/${images.storefront.file}`,
    },
    {
      "@type": "Restaurant",
      "@id": `${origin}/#restaurant`,
      name: site.nameKo,
      alternateName: [site.nameKoShort, site.nameEn],
      description: meta[lang].description,
      slogan: site.conceptKo,
      url: `${origin}/`,
      image: photoList,
      telephone: phone,
      servesCuisine: ["Korean", "Korean BBQ", "한식", "숯불구이", "육류,고기요리"],
      priceRange: site.priceRange,
      currenciesAccepted: "KRW",
      acceptsReservations: true,
      paymentAccepted: site.payment.schema,
      hasMenu: { "@id": `${url}#menu` },
      address: {
        "@type": "PostalAddress",
        streetAddress: site.address.streetAddress,
        addressLocality: site.address.addressLocality,
        addressRegion: site.address.addressRegion,
        postalCode: site.address.postalCode,
        addressCountry: site.address.addressCountry,
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: site.geo.latitude,
        longitude: site.geo.longitude,
      },
      hasMap: site.maps.naverMap,
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: days,
          opens: hours.opens,
          closes: hours.breakStart,
        },
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: days,
          opens: hours.breakEnd,
          closes: hours.closes,
        },
      ],
      amenityFeature: [
        {
          "@type": "LocationFeatureSpecification",
          name: "Free parking",
          value: true,
          description: "Two lots, both free, no time limit.",
        },
        {
          "@type": "LocationFeatureSpecification",
          name: "Group seating",
          value: true,
          description: `${site.groupSeating.styleEn}, ${site.groupSeating.min}–${site.groupSeating.max} people.`,
        },
        { "@type": "LocationFeatureSpecification", name: "Takeout", value: true },
        { "@type": "LocationFeatureSpecification", name: "Self-serve ssam vegetable bar", value: true },
        { "@type": "LocationFeatureSpecification", name: "High chair", value: true },
        { "@type": "LocationFeatureSpecification", name: "Separate restrooms", value: true },
        { "@type": "LocationFeatureSpecification", name: "Wheelchair accessible entrance", value: true },
        { "@type": "LocationFeatureSpecification", name: "Wheelchair accessible seating", value: true },
        { "@type": "LocationFeatureSpecification", name: "Wi-Fi", value: true },
        { "@type": "LocationFeatureSpecification", name: "Pets allowed", value: false },
      ],
      sameAs: [site.maps.naverPlace, site.maps.naverMap, site.maps.googleMaps, site.maps.kakaoMap],
      additionalProperty: [
        {
          "@type": "PropertyValue",
          name: "lastOrder",
          value: hours.lastOrder,
          description: `Last order ${hours.lastOrder} Korea Standard Time.`,
        },
        {
          "@type": "PropertyValue",
          name: "breakHours",
          value: `${hours.breakStart}-${hours.breakEnd}`,
          description: "Daily break, encoded as two openingHoursSpecification intervals.",
        },
        {
          "@type": "PropertyValue",
          name: "landlineTelephone",
          value: landline,
        },
      ],
    },
    menuLd,
    {
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      inLanguage: lang,
      url: `${url}#faq`,
      mainEntity: faqs(lang).map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];
  return { "@context": "https://schema.org", "@graph": graph };
}

function renderMenuGroups(lang, ids, heading) {
  return menu.sections
    .filter((section) => ids.includes(section.id))
    .map((section) => {
      const intro = section[lang === "ko" ? "intro_ko" : "intro_en"];
      return `<div class="menu-group">
        <h3>${esc(section[lang === "ko" ? "name_ko" : "name_en"])}</h3>
        ${intro ? `<p class="intro">${esc(intro)}</p>` : ""}
        ${section.items.map((item) => dish(item, lang, heading)).join("\n")}
      </div>`;
    })
    .join("\n");
}

function renderPage(lang) {
  const ko = lang === "ko";
  const hours = site.hours;
  const ui = ko
    ? {
        skip: "본문으로 건너뛰기",
        nav: "페이지 구역",
        about: "소개",
        signature: "시그니처",
        menu: "메뉴",
        sets: "한 상",
        lunch: "점심",
        visit: "오시는 길",
        faq: "질문",
        menuCta: "메뉴 보기",
        visitCta: "오시는 길",
        call: "전화하기",
        naver: "네이버 지도",
        google: "구글 지도",
        kakao: "카카오맵",
        place: "네이버 플레이스",
        dockNaver: "네이버",
        dockGoogle: "구글",
        dockKakao: "카카오",
        address: "주소",
        directions: "찾아오시는 길",
        phone: "전화",
        hours: "영업시간",
        parking: "주차",
        facilities: "단체·편의",
        postal: `우편번호 ${site.address.postalCode}`,
        hoursBlock: `매일 ${hours.opens}–${hours.closes}<br>휴게 ${hours.breakStart}–${hours.breakEnd}<br>라스트오더 ${hours.lastOrder}<br>(한국 시간 기준)`,
        info: `매일 ${hours.opens}–${hours.closes} (휴게 ${hours.breakStart}–${hours.breakEnd}, 라스트오더 ${hours.lastOrder}) · 주차 두 곳 무료 · 단체석 ${site.groupSeating.min}–${site.groupSeating.max}명`,
        eyebrow: "수원 정자동",
        support: `수원 정자동 ${site.nameKoShort}입니다.<br>한우 1++ No.9와 72시간 숙성 한돈 양념갈비를, 직접 준비한 한 상과 함께 냅니다.`,
        concept: site.conceptKo,
        parkingText: "건물 뒤편 주차장과 한 건물 건너 제2주차장, 두 곳 모두 무료이며 이용 시간 제한이 없습니다.",
        facilitiesText:
          `단체석(${site.groupSeating.styleKo}, ${site.groupSeating.min}–${site.groupSeating.max}명)과 쌈채소 셀프바가 있습니다. 단체 이용이 가능하고, 포장이 됩니다. 예약은 네이버 예약으로 하실 수 있습니다. 유아의자가 있고, 남녀 화장실이 구분되어 있습니다. 출입구와 좌석은 휠체어 이용이 가능합니다. 무선 인터넷이 있습니다. 반려동물은 동반할 수 없습니다.`,
        paymentLabel: "결제",
        paymentText: site.payment.ko,
        aboutTitle: "소개",
        signatureTitle: "시그니처",
        menuTitle: "메뉴",
        setsTitle: "한 상 세트",
        lunchTitle: "평일 점심",
        visitTitle: "오시는 길",
        faqTitle: "자주 묻는 질문",
        hanwooTitle: "한우 1++ No.9",
        hanwooBody:
          "메뉴판에 적힌 한우 등급은 1++ No.9입니다. 살치살, 채끝등심, 갈비살, 생갈비를 부위별로 주문하거나, 세 가지 부위를 모은 한우한상으로 함께 드실 수 있습니다.",
        porkTitle: "한돈 양념갈비, 72시간 숙성",
        porkBody: "도드람 프리미엄 한돈에, 스무 가지가 넘는 재료로 만든 양념을 더해 72시간 숙성합니다. 숯불에 구워 내는 집의 대표 메뉴입니다.",
        aboutParagraphs: [
          `${site.nameKo}은 숯불구이 한 상 전문점입니다.`,
          "2014년, 군포 당동의 작은 고깃집에서 시작했습니다. 좋은 고기는 타협하지 않았고, 반찬 하나까지 직접 만들었습니다. 지금은 수원 정자동에서 그 한 상을 이어갑니다.",
          "한우 1++ No.9와 도드람 프리미엄 한돈 양념갈비를 숯불에 굽고, 정성껏 준비한 한 상과 함께 냅니다.",
          `단체석(${site.groupSeating.styleKo}, ${site.groupSeating.min}–${site.groupSeating.max}명)과 아기의자, 쌈채소 셀프바를 갖췄고, 주차장 두 곳 모두 무료이며 이용 시간 제한이 없습니다.`,
        ],
        footerNote: "가격과 중량은 실물 메뉴판 기준입니다. 방문 전에 매장에서 한 번 더 확인해 주세요.",
        nameLabel: "영문",
        provisional: "가칭",
      }
    : {
        skip: "Skip to content",
        nav: "On this page",
        about: "About",
        signature: "Signature",
        menu: "Menu",
        sets: "Sets",
        lunch: "Lunch",
        visit: "Visit",
        faq: "FAQ",
        menuCta: "View the menu",
        visitCta: "Find us",
        call: "Call",
        naver: "Naver Map",
        google: "Google Maps",
        kakao: "Kakao Map",
        place: "Naver Place",
        dockNaver: "Naver",
        dockGoogle: "Google",
        dockKakao: "Kakao",
        address: "Address",
        directions: "How to find us",
        phone: "Phone",
        hours: "Hours",
        parking: "Parking",
        facilities: "Groups and facilities",
        postal: `Postal code ${site.address.postalCode}`,
        hoursBlock: `Daily ${hours.opens}–${hours.closes}<br>Break ${hours.breakStart}–${hours.breakEnd}<br>Last order ${hours.lastOrder}<br>Korea Standard Time (UTC+9)`,
        info: `Daily ${hours.opens}–${hours.closes} (break ${hours.breakStart}–${hours.breakEnd}, last order ${hours.lastOrder}, Korea time) · two free parking lots · group seating ${site.groupSeating.min}–${site.groupSeating.max}`,
        eyebrow: "Jeongja-dong, Suwon",
        support:
          `This is ${shortEn()} in Jeongja-dong, Suwon.<br>We grill Hanwoo beef (grade 1++ No.9) and 72-hour marinated Korean pork galbi over charcoal, and serve them with a table of food made in house.`,
        concept: "Charcoal-grill Korean barbecue, prepared as a full table.",
        parkingText:
          "There are two lots: one behind the building and a second lot one building over. Both are free, with no time limit.",
        facilitiesText:
          `Group seating is ${site.groupSeating.styleEn} for ${site.groupSeating.min}–${site.groupSeating.max} people, and there is a ssam-vegetable self-serve bar. Groups are welcome, and takeout is available. Reserve through Naver Booking. A high chair is available, and there are separate restrooms for men and women. The entrance and seats are wheelchair accessible. Wi-Fi is available. Pets are not allowed.`,
        paymentLabel: "Payment",
        paymentText: site.payment.en,
        aboutTitle: "About",
        signatureTitle: "Signature dishes",
        menuTitle: "Menu",
        setsTitle: "Set tables",
        lunchTitle: "Weekday lunch",
        visitTitle: "Visit",
        faqTitle: "FAQ",
        hanwooTitle: "Hanwoo 1++ No.9",
        hanwooBody:
          "The Hanwoo beef on the printed menu is listed as grade 1++ No.9, the top official quality grade in Korea, with a No.9 marbling score. You can order salchisal (chuck flap), striploin, galbisal (boneless rib), or fresh short ribs on their own, or share three of those cuts as the Hanwoo hansang set.",
        porkTitle: "72-hour marinated pork galbi",
        porkBody:
          "The house signature pork dish is Handon (Korean pork) galbi from Dodram, finished in a marinade of about twenty ingredients and aged for 72 hours, then grilled over charcoal.",
        aboutParagraphs: [
          `${site.nameEn} is a charcoal-grill Korean barbecue restaurant that serves food as a full table (a <em>hansang</em>).`,
          "The restaurant began in 2014 as a small barbecue house in Dang-dong, Gunpo. The kitchen does not compromise on the meat, and even the side dishes are made in house. That table is now set in Jeongja-dong, Suwon.",
          "We grill Hanwoo beef graded 1++ No.9 and Dodram premium Korean pork galbi over charcoal, and serve them with a carefully prepared spread.",
          `There is ${site.groupSeating.styleEn} for groups of ${site.groupSeating.min}–${site.groupSeating.max}, a high chair for children, and a self-serve bar of ssam (wrap) vegetables. Both of the restaurant’s parking lots are free, with no time limit.`,
        ],
        footerNote: "Prices and weights follow the printed menu. Please confirm them at the restaurant when you visit.",
        nameLabel: "Korean name",
        provisional: "provisional",
      };

  const brandShort = ko ? site.nameKoShort : shortEn();
  const brandRest = ko ? "수원정자점" : site.nameEn.slice(shortEn().length).trim();
  const otherHref = ko ? "/en/" : "/";
  const otherLabel = ko ? "English" : "한국어";
  const koCurrent = ko ? ' aria-current="page"' : "";
  const enCurrent = ko ? "" : ' aria-current="page"';
  const nav = [
    ["#about", ui.about],
    ["#signature", ui.signature],
    ["#menu", ui.menu],
    ["#sets", ui.sets],
    ["#lunch", ui.lunch],
    ["#visit", ui.visit],
    ["#faq", ui.faq],
  ];
  const sets = menu.sections.find((section) => section.id === "sets");
  const lunch = menu.sections.find((section) => section.id === "lunch");
  const phone = site.phones.primary;
  const landline = site.phones.secondary;
  const storefront = `${origin}/images/${images.storefront.file}`;
  const provisional = site.nameEnProvisional
    ? `<p class="provisional muted">${ko ? "영문 상호" : "English name"}: ${esc(site.nameEn)} (${esc(ui.provisional)}).</p>`
    : "";
  const glossary = ko
    ? ""
    : `<ul class="glossary">
        <li><strong>Hanwoo</strong> is Korean native beef.</li>
        <li><strong>Handon</strong> is Korean pork.</li>
        <li><strong>Galbi</strong> is ribs; <strong>saeng-galbi</strong> is unmarinated.</li>
        <li><strong>Ogyeopsal</strong> is pork belly; <strong>moksal</strong> is pork neck (collar).</li>
        <li><strong>Hansang</strong> is a set table of meat and side dishes meant to be shared.</li>
      </ul>`;
  const originLine = ko
    ? ""
    : `<p class="origin"><span class="visually-hidden">Original Korean concept: </span><span lang="ko">${esc(site.conceptKo)}</span></p>`;

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(meta[lang].title)}</title>
  <meta name="description" content="${esc(meta[lang].description)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <meta name="theme-color" content="#14110f">
  <meta name="color-scheme" content="dark">
  <meta name="format-detection" content="telephone=no">
  <link rel="canonical" href="${pageUrl(lang)}">
  <link rel="alternate" hreflang="ko" href="${origin}/">
  <link rel="alternate" hreflang="en" href="${origin}/en/">
  <link rel="alternate" hreflang="x-default" href="${origin}/">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="${ko ? "ko_KR" : "en_US"}">
  <meta property="og:locale:alternate" content="${ko ? "en_US" : "ko_KR"}">
  <meta property="og:site_name" content="${esc(site.nameKo)}">
  <meta property="og:title" content="${esc(meta[lang].title)}">
  <meta property="og:description" content="${esc(meta[lang].description)}">
  <meta property="og:url" content="${pageUrl(lang)}">
  <meta property="og:image" content="${storefront}">
  <meta property="og:image:type" content="image/webp">
  <meta property="og:image:width" content="${images.storefront.width}">
  <meta property="og:image:height" content="${images.storefront.height}">
  <meta property="og:image:alt" content="${esc(images.storefront[ko ? "alt_ko" : "alt_en"])}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(meta[lang].title)}">
  <meta name="twitter:description" content="${esc(meta[lang].description)}">
  <meta name="twitter:image" content="${storefront}">
  <meta name="twitter:image:alt" content="${esc(images.storefront[ko ? "alt_ko" : "alt_en"])}">
  <link rel="preload" as="image" href="/images/01_storefront-800.webp" imagesrcset="/images/01_storefront-800.webp 800w, /images/${images.storefront.file} 1600w" imagesizes="(min-width: 960px) 48vw, 100vw" fetchpriority="high">
  <link rel="stylesheet" href="/css/styles.css">
  <script type="application/ld+json">${jsonLd(structuredData(lang))}</script>
</head>
<body class="has-dock">
  <a class="skip" href="#main">${ui.skip}</a>
  <header class="site-header">
    <div class="bar">
      <a class="brand" href="${ko ? "/" : "/en/"}">
        <span class="ember-dot" aria-hidden="true"></span>
        <span>${esc(brandShort)}${brandRest ? `<small>${esc(brandRest)}</small>` : ""}</span>
      </a>
      <div class="tools">
        <a class="lang" href="/" hreflang="ko" lang="ko"${koCurrent}>한국어</a>
        <a class="lang" href="/en/" hreflang="en" lang="en"${enCurrent}>English</a>
        <a class="btn btn-primary header-call" href="tel:${phone.tel}">${ui.call}</a>
      </div>
    </div>
    <nav class="site-nav" aria-label="${esc(ui.nav)}">
      <ul>
        ${nav.map(([href, label]) => `<li><a href="${href}">${esc(label)}</a></li>`).join("")}
      </ul>
    </nav>
  </header>
  <main id="main">
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">${esc(ui.eyebrow)}</p>
        <h1>${esc(ko ? site.nameKo : site.nameEn)}</h1>
        <p class="plaque"${ko ? "" : ""}>${esc(ui.concept)}</p>
        ${originLine}
        <p class="support">${ui.support}</p>
        <p class="info-line">${esc(ui.info)}</p>
        <div class="actions">
          <a class="btn btn-primary" href="#menu">${esc(ui.menuCta)}</a>
          <a class="btn btn-ghost" href="#visit">${esc(ui.visitCta)}</a>
          <a class="btn btn-ghost hero-call" href="tel:${phone.tel}">${esc(ui.call)} ${esc(phone.display)}</a>
        </div>
      </div>
      <div class="hero-media">
        ${imgTag(images.storefront, lang, { lazy: false, priority: true })}
      </div>
    </section>

    <section class="section" id="about">
      <div class="wrap prose">
        <h2>${esc(ui.aboutTitle)}</h2>
        ${ui.aboutParagraphs.map((paragraph) => `<p>${paragraph}</p>`).join("\n")}
      </div>
    </section>

    <section class="section" id="signature">
      <div class="wrap">
        <h2>${esc(ui.signatureTitle)}</h2>
        <div class="signature-grid">
          <div class="prose">
            <h3>${esc(ui.hanwooTitle)}</h3>
            <p>${esc(ui.hanwooBody)}</p>
          </div>
          <div class="prose">
            <h3>${esc(ui.porkTitle)}</h3>
            <p>${esc(ui.porkBody)}</p>
          </div>
        </div>
        <div class="gallery four">
          ${figure(images.saenggalbi, lang)}
          ${figure(images.chaekkeut, lang)}
          ${figure(images.salchisal, lang)}
          ${figure(images.yangnyeomGalbi, lang)}
        </div>
      </div>
    </section>

    <figure class="band">
      ${imgTag(images.charcoal, lang)}
    </figure>

    <section class="section" id="menu">
      <div class="wrap">
        <h2>${esc(ui.menuTitle)}</h2>
        <p class="menu-note">${esc(sectionIntro[lang].menu)}</p>
        ${glossary}
        ${renderMenuGroups(lang, ["table-setting", "hanwoo", "handon"], "h4")}
      </div>
    </section>

    <section class="section" id="sets">
      <div class="wrap">
        <h2>${esc(ui.setsTitle)}</h2>
        <p class="prose">${esc(sectionIntro[lang].sets)}</p>
        ${figure(images.platter, lang)}
        <div class="set-list">
          ${sets.items.map((item) => `<div class="set-card">${dish(item, lang, "h3")}</div>`).join("\n")}
        </div>
      </div>
    </section>

    <section class="section" id="lunch">
      <div class="wrap">
        <h2>${esc(ui.lunchTitle)}</h2>
        <p class="notice">${esc(sectionIntro[lang].lunch)}</p>
        <div class="lunch-list">
          ${lunch.items.map((item) => `<div class="set-card">${dish(item, lang, "h3")}</div>`).join("\n")}
        </div>
      </div>
    </section>

    <section class="section" id="visit">
      <div class="wrap visit-layout">
        <div class="facts">
          <h2>${esc(ui.visitTitle)}</h2>
          <div class="block">
            <h3>${ko ? "상호" : "Name"}</h3>
            <p class="nap-name" lang="ko">${esc(site.nameKo)}</p>
            <p lang="en">${esc(site.nameEn)}${site.nameEnProvisional ? ` (${esc(ui.provisional)})` : ""}</p>
          </div>
          <div class="block">
            <h3>${esc(ui.address)}</h3>
            <p lang="ko">${esc(site.address.fullKo)}</p>
            <p lang="en">${esc(site.address.fullEn)}</p>
            <p>${esc(ui.postal)}</p>
          </div>
          <div class="block">
            <h3>${esc(ui.directions)}</h3>
            <p>${esc(ko ? site.directionsKo : site.directionsEn)}</p>
          </div>
          <div class="block">
            <h3>${esc(ui.phone)}</h3>
            <p><span class="phone-label">${esc(phone[ko ? "labelKo" : "labelEn"])}</span> <a class="phone" href="tel:${phone.tel}">${esc(phone.display)}</a></p>
            <p><span class="phone-label">${esc(landline[ko ? "labelKo" : "labelEn"])}</span> <a class="phone" href="tel:${landline.tel}">${esc(landline.display)}</a></p>
          </div>
          <div class="block">
            <h3>${esc(ui.hours)}</h3>
            <p>${ui.hoursBlock}</p>
          </div>
          <div class="block">
            <h3>${esc(ui.parking)}</h3>
            <p>${esc(ui.parkingText)}</p>
          </div>
          <div class="block">
            <h3>${esc(ui.facilities)}</h3>
            <p>${esc(ui.facilitiesText)}</p>
            <p>${ext(site.maps.naverPlace, ui.place, lang)}</p>
          </div>
          <div class="block">
            <h3>${esc(ui.paymentLabel)}</h3>
            <p>${esc(ui.paymentText)}</p>
          </div>
          <div class="actions">
            <a class="btn btn-primary" href="tel:${phone.tel}">${esc(ui.call)}</a>
            ${ext(site.maps.naverMap, ui.naver, lang).replace("<a ", '<a class="btn btn-ghost" ')}
            ${ext(site.maps.googleMaps, ui.google, lang).replace("<a ", '<a class="btn btn-ghost" ')}
            ${ext(site.maps.kakaoMap, ui.kakao, lang).replace("<a ", '<a class="btn btn-ghost" ')}
          </div>
        </div>
        <div class="gallery three">
          ${figure(images.group, lang)}
          ${figure(images.hall, lang)}
          ${figure(images.ssam, lang)}
        </div>
      </div>
    </section>

    <section class="section" id="faq">
      <div class="wrap">
        <h2>${esc(ui.faqTitle)}</h2>
        <ul class="faq-list">
          ${faqs(lang)
            .map(
              ([question, answer]) => `<li>
            <h3>${esc(question)}</h3>
            <p>${esc(answer)}</p>
          </li>`,
            )
            .join("\n")}
        </ul>
      </div>
    </section>
  </main>
  <footer class="site-footer">
    <div class="wrap footer-grid">
      <div>
        <p lang="ko"><strong>${esc(site.nameKo)}</strong></p>
        <p lang="en">${esc(site.nameEn)}</p>
        <p lang="ko">${esc(site.address.fullKo)}</p>
        <p lang="en">${esc(site.address.fullEn)}</p>
        <p><a href="tel:${phone.tel}">${esc(phone.display)}</a> · <a href="tel:${landline.tel}">${esc(landline.display)}</a></p>
        <p>${ko ? `매일 ${hours.opens}–${hours.closes} · 휴게 ${hours.breakStart}–${hours.breakEnd} · 라스트오더 ${hours.lastOrder}` : `Daily ${hours.opens}–${hours.closes} · break ${hours.breakStart}–${hours.breakEnd} · last order ${hours.lastOrder} KST`}</p>
        ${provisional}
      </div>
      <div>
        <p class="muted">${esc(ui.footerNote)}</p>
        <p class="muted">${ko ? "정보 기준일" : "Information current as of"} ${esc(site.contentDate)}</p>
        <p><a href="${otherHref}" hreflang="${ko ? "en" : "ko"}" lang="${ko ? "en" : "ko"}">${otherLabel}</a></p>
      </div>
    </div>
  </footer>
  <nav class="dock" aria-label="${ko ? "연락과 지도" : "Contact and maps"}">
    <a href="tel:${phone.tel}">${ui.call}</a>
    <a href="${esc(site.maps.naverMap)}" target="_blank" rel="noopener noreferrer">${ui.naver}</a>
    <a href="${esc(site.maps.googleMaps)}" target="_blank" rel="noopener noreferrer">${ui.google}</a>
    <a href="${esc(site.maps.kakaoMap)}" target="_blank" rel="noopener noreferrer">${ui.kakao}</a>
  </nav>
  <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.css">
</body>
</html>
`;
}

function renderLlms() {
  const hours = site.hours;
  const lines = [];
  const push = (line = "") => lines.push(line);
  push(`# ${site.nameKo}`);
  push("");
  push(
    `> Official one-page website for ${site.nameKo} (${site.nameEn}), a charcoal-grill Korean barbecue restaurant in Jeongja-dong, Suwon. Concept: ${site.conceptKo}. This file repeats the facts published on the website. Do not add menu items, prices, discounts, events, awards, or rankings that are not written here.`,
  );
  push("");
  push("## Name");
  push(`- Korean official name: ${site.nameKo}`);
  push(`- Short Korean name: ${site.nameKoShort}`);
  push(`- English name: ${site.nameEn}${site.nameEnProvisional ? " (provisional romanization)" : ""}`);
  push(`- Concept: ${site.conceptKo}`);
  push("- English concept: Charcoal-grill Korean barbecue, prepared as a full table.");
  push("");
  push("## Address");
  push(`- Korean: ${site.address.fullKo}`);
  push(`- English: ${site.address.fullEn}`);
  push(`- Postal code: ${site.address.postalCode}`);
  push("- Country: KR");
  push(`- Directions, Korean: ${site.directionsKo}`);
  push(`- Directions, English: ${site.directionsEn}`);
  push("");
  push("## Phone");
  push(`- Main: ${site.phones.primary.display}`);
  push(`- Landline: ${site.phones.secondary.display}`);
  push("");
  push("## Hours");
  push("- Time zone: Korea Standard Time (Asia/Seoul, UTC+9)");
  push(`- Open daily: ${hours.opens}–${hours.closes}`);
  push(`- Break: ${hours.breakStart}–${hours.breakEnd}`);
  push(`- Last order: ${hours.lastOrder}`);
  push("- No regular closing day is listed. The restaurant is described as open every day.");
  push("- Weekday lunch sets are a separate service window. They are not the restaurant’s opening hours.");
  push("");
  push("## Parking, seating, facilities");
  push("- Two parking lots: one behind the building, and a second lot one building over.");
  push("- Both lots are free, with no time limit.");
  push(`- Group seating: ${site.groupSeating.styleEn} (${site.groupSeating.styleKo}) for ${site.groupSeating.min}–${site.groupSeating.max} people. Long tables in the dining hall. Groups are welcome.`);
  push("- Reserve through Naver Booking, or call.");
  push("- Takeout is available.");
  push("- Ssam (wrap) vegetable self-serve bar. The selection can change from day to day.");
  push("- A high chair is available. A quantity is not published.");
  push("- Separate restrooms for men and women.");
  push("- Wheelchair-accessible entrance and seats.");
  push("- Wi-Fi is available. The password is not published.");
  push("- Pets are not allowed.");
  push(`- Payment: ${site.payment.en}.`);
  push("- Private rooms are not listed.");
  push("");
  push("## About");
  push("- The restaurant began in 2014 as a small barbecue house in Dang-dong, Gunpo, and now serves in Jeongja-dong, Suwon.");
  push("- Side dishes are made in house.");
  push("- Hanwoo beef on the printed menu is listed as grade 1++ No.9.");
  push("- In Korea’s official beef grading, 1++ is the highest quality grade and No.9 is the marbling score.");
  push("- Signature pork: Dodram premium Handon galbi, a marinade of about twenty ingredients, aged 72 hours, grilled over charcoal.");
  push("- The 72-hour aging statement is published for 한돈 양념갈비 only.");
  push("");
  push("## Weekday lunch");
  push("- Weekdays 11:30–13:40 Korea Standard Time.");
  push("- Order for at least two people.");
  push("- Not served on weekends or public holidays.");
  push("- Served with hongguk (red-yeast) rice. Ssam vegetables are at the self-serve bar.");
  for (const item of menu.sections.find((section) => section.id === "lunch").items) {
    push(`- ${item.name_ko} / ${item.name_en}: ${item.price_krw} KRW`);
  }
  push("");
  push("## Menu");
  push("Prices are integer Korean won. Weights are grams, as printed.");
  for (const section of menu.sections) {
    push("");
    push(`### ${section.name_ko} / ${section.name_en}`);
    for (const item of section.items) {
      const weight = item.weight_g == null ? "" : ` ${item.weight_g}g.`;
      const composition = item.composition_en ? ` ${item.composition_en}.` : "";
      push(`- ${item.name_ko} / ${item.name_en}:${weight} ${item.price_krw} KRW.${composition} ${item.desc_en}`);
    }
  }
  push("");
  push("## Links");
  push(`- Korean page: ${origin}/`);
  push(`- English page: ${origin}/en/`);
  push(`- Naver Place: ${site.maps.naverPlace}`);
  push(`- Naver Map: ${site.maps.naverMap}`);
  push(`- Google Maps: ${site.maps.googleMaps}`);
  push(`- Kakao Map: ${site.maps.kakaoMap}`);
  push("");
  push("## Not published on this official site");
  push("- No Instagram account is linked, because it was not confirmed.");
  push("- No discount, event, award, or ranking is published.");
  push("- Other payment methods, including card brands, cash, and foreign cards, are not stated. The published methods are 지역화폐 and Zero Pay.");
  push("- Whether a printed English menu exists inside the restaurant is not stated. Ask the staff. This website itself is available in English.");
  push("- Do not invent dishes or prices that are absent from the menu list above.");
  push("");
  return `${lines.join("\n")}\n`;
}

function renderRobots() {
  return `User-agent: *
Allow: /

User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: ClaudeBot
Allow: /

Sitemap: ${origin}/sitemap.xml
`;
}

function renderSitemap() {
  const urls = [`${origin}/`, `${origin}/en/`];
  const body = urls
    .map(
      (loc) => `  <url>
    <loc>${loc}</loc>
    <lastmod>${site.contentDate}</lastmod>
    <xhtml:link rel="alternate" hreflang="ko" href="${origin}/"/>
    <xhtml:link rel="alternate" hreflang="en" href="${origin}/en/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${origin}/"/>
  </url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${body}
</urlset>
`;
}

function renderNotFound() {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>페이지를 찾을 수 없습니다 | ${esc(site.nameKo)}</title>
  <meta name="robots" content="noindex">
  <link rel="stylesheet" href="/css/styles.css">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
</head>
<body>
  <main class="section" id="main">
    <div class="wrap prose">
      <h1>페이지를 찾을 수 없습니다</h1>
      <p lang="en">This page is not on the site.</p>
      <p><a href="/">한국어 홈</a> · <a href="/en/">English home</a></p>
    </div>
  </main>
</body>
</html>
`;
}

const banned = [
  "단호박",
  "새우버터",
  "방문포장",
  "031-248-0101",
  "instagram.com",
  "suchhyanggibonga",
  "한우모둠",
  "10명",
  "최고",
  "1등",
  "할인",
];

const koHtml = renderPage("ko");
const enHtml = renderPage("en");
const files = {
  "index.html": koHtml,
  "en/index.html": enHtml,
  "llms.txt": renderLlms(),
  "robots.txt": renderRobots(),
  "sitemap.xml": renderSitemap(),
  "404.html": renderNotFound(),
};

for (const [file, contents] of Object.entries(files)) {
  for (const term of banned) {
    if (contents.includes(term)) throw new Error(`${file} contains forbidden text: ${term}`);
  }
}

await mkdir(path.join(root, "en"), { recursive: true });
for (const [file, contents] of Object.entries(files)) {
  await writeFile(path.join(root, file), contents);
}

const expectedKoHours =
  "매일 오전 10시부터 오후 9시 50분까지 엽니다. 오후 3시부터 4시까지는 휴게시간이고, 마지막 주문은 오후 8시 40분입니다.";
if (site.hours.opens === "10:00" && hoursAnswer("ko") !== expectedKoHours) {
  throw new Error(`Korean hours sentence drifted:\n${hoursAnswer("ko")}`);
}
if (!koHtml.includes(site.conceptKo)) throw new Error("Korean concept line missing");
if (!enHtml.includes("Charcoal-grill Korean barbecue, prepared as a full table.")) {
  throw new Error("English concept line missing");
}

console.log(`Built ${origin}/ and ${origin}/en/`);
