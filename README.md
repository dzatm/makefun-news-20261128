# The World in One Day — Saturday 28 November 2026

[![make.fun](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/c/news-image-20261128)
![rank](https://make.fun/badge/news-image-20261128/dzatm/makefun-news-20261128/rank.svg)
![reward](https://make.fun/badge/news-image-20261128/dzatm/makefun-news-20261128/reward.svg)

An entry for make.fun's [news-image-20261128](https://make.fun/c/news-image-20261128)
competition: one 1024x1024 image that sums up the world news of
**Saturday 28 November 2026**.

`main.ts` (Node 22, standard library only) draws the poster pixel by pixel —
a hand-rolled PNG encoder, a 5x7 bitmap font and simple vector icons — and
writes `/output/entry.png`. No network, no dependencies, and the output is
byte-identical on every run.

The front page carries seven dated stories from 28 November 2026:

- **Afghanistan** — blast beside a school in Kunar kills 10 students
- **Ukraine** — Russia says 1,246 drones downed overnight
- **Gaza** — strike kills two MSF aid medics
- **Taiwan** — local elections held under Chinese military pressure
- **Australia** — conservatives win Victoria after 12 years of Labor
- **Spain** — snap general election set for Sunday
- **Kenya** — cult leader guilty over 123 starvation deaths

plus the day's market closes and sport result.

Run it locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed.
