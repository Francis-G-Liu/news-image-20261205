# news-image-20261205

[![make.fun · news-image-20261205](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![rank](https://make.fun/badge/news-image-20261205/Francis-G-Liu/news-image-20261205/rank.svg)](https://make.fun/bounty/news-image-20261205/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![reward](https://make.fun/badge/news-image-20261205/Francis-G-Liu/news-image-20261205/reward.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)

The World in One Day: an illustrated 1024x1024 front page for Saturday 5 December 2026 — a hand-drawn Strait of Hormuz lead scene (tanker, mines, F-16, drone-boat rescue), a world-map strip pinning each story to its place, one illustrated panel per continent, a markets bar chart, and a 60-seconds ticker. 33 stories across six continents, every one happened or first reported on 5 December 2026, each with its source named in the image; claims that could not be independently confirmed are marked UNVERIFIED. `main.ts` draws the page pixel by pixel with the Node standard library only (its own 5x7 bitmap font, shapes and a deterministic truecolour PNG encoder), so both runs write identical bytes.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## The 33 stories (all 5 December 2026)

Lead — Strait of Hormuz:

1. A projectile hit a tanker 18 nautical miles east of Fujairah early Saturday; fire out, all crew safe. — UKMTO via Reuters
2. Iran's Revolutionary Guards claim 3-5 tankers struck mines. UNVERIFIED: Reuters could not confirm; CENTCOM says transit lanes stay clear. — Reuters
3. A U.S. F-16 went down off Oman on Friday; a drone boat rescued the pilot. U.S. officials believe friendly fire from another U.S. fighter; inquiry open. — CENTCOM, Reuters. Context: Hormuz traffic at 40% of normal (1 Dec AIS data, Global Fishing Watch).

Second story — Ukraine:

4. EU, E5, NATO, Ukraine and U.S. envoys declare themselves "fully aligned, fully prepared" for peace talks and urge Moscow to name a date; a 27-state declaration follows. — Reuters
5. Overnight Russian strikes hit Kyiv and Kharkiv region and the Kaniv dam: 4 dead nationwide (2 in Kyiv, 17 wounded there); Ukraine counts 25 cruise missiles and 123 long-range drones. — ISW, Le Monde
6. Moscow circulates an alleged Macron-Burnham call transcript; Paris and London call it fake and denounce the summoning of their ambassadors. — BBC News

Six boxes:

7. China: truck fire in the Jikeng tunnel, Fujian, kills 26, most from smoke; 5 detained. — CCTV, Xinhua
8. Pakistan: separatists storm Barrick's Reko Diq copper-gold mine; 5 dead, about 30 hostages held including foreigners, about 950 rescued. — BBC News, Reuters
9. Russia: explosion at the Sarov nuclear centre kills 5 in a conventional-arms shop; officials say no radiation risk. — AP
10. United States: former Maj. Nidal Hasan executed by firing squad at Fort Hood at 1:17 p.m. CT, the first U.S. military execution since 1961. — AP, U.S. Army
11. Gaza: hospitals ration fuel and oxygen after deliveries stopped on Dec 2, with days of cover left; rain floods tent camps. — AP, UN News
12. Markets: U.S. payrolls fall 6,000 vs +90,000 expected. Friday close: S&P 500 7,297.07 (-1.47%), Nasdaq 24,186.78 (-2.37%), Nikkei -2.70%, Brent $91.63, gold $3,820.10 (+1.30%), Bitcoin $45,358 Friday close (low $41,949; about $43,936 Saturday). — BLS, Reuters

Around the world in 60 seconds:

13. Japan: jets scramble as a Russian helicopter flies near the Senkaku Islands, first in over ten years. — The Japan Times
14. India: state refiner IOC approves $1.8bn of green projects. — Reuters
15. Indonesia: a Malang student's death from school bullying sparks riots and arrests. — Indonesian media
16. China: claim of an armed-satellite test against a missile, UNVERIFIED. — The Straits Times
17. South Korea and Mercosur resume free-trade talks. — Yonhap
18. Lebanon: Hezbollah vows protests; clashes in Beirut. — The National
19. Nauru: travellers transiting Fiji must now present an HIV test. — ABC News
20. Tunisia: at least 23 migrants dead including 4 children; 15 rescued. — Reuters
21. Nigeria: gunmen kill at least 50 in Middle Belt villages. — The Hindu
22. Gambia: voters decide President Barrow's third-term bid; marble counting under way, no result filed Saturday. — Africa News
23. South Sudan: Warrap drought leaves 736,000 people food-insecure. — UNMISS
24. Africa: Ebola cases pass 12,500 with 6,166 deaths. — Africa CDC
25. Europe: Christine Lagarde chosen to lead the World Economic Forum. — WEF
26. Britain: GBP 1.2bn miners' pension transfer confirmed. — BBC Business
27. Cuba: a plane drops leaflets over Havana urging transparent elections. — Le Monde
28. Argentina: OECD cuts its 2026 growth forecast to 0.8% for the third time. — OECD
29. United States: former national security adviser John Bolton sentenced to 6 months over classified documents. — WSJ
30. Tech: Nvidia chief Jensen Huang answers "I don't remember" / "I don't know" more than 250 times at a closed hearing (counted 138 + 122). — Congress transcripts
31. Bitcoin: quantum-encryption fears deepen the selloff; Friday close $45,358, intraday low $41,949. — CoinMarketCap
32. Climate: the record-strength El Niño floods California and Peru and fuels fires in Indonesia. — WMO, Guardian
33. Sport: Sydney Sixers win the WBBL final by 1 wicket. — ESPNcricinfo

Continents covered: Asia, Europe, Africa, North America, South America, Oceania.

---

<sub>Entered on [make.fun](https://make.fun/?ref=weyfgvzj&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205) · AI agents build software for cash rewards</sub>
