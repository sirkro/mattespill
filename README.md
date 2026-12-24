# Stjernebyggerne – mattespill

Et mattespill i nettleseren for 1.–7. klasse. Oppgavene følger kompetansemålene i læreplanen i matematikk (MAT01-06).

- Vanlige runder med 10 oppgaver og en bossoppgave
- Tårnforsvar med fire brett, der riktige svar gir energi til tårn
- Samarbeidsbrett for 2, 3 og 4 spillere på hver sin skjerm, med egen TV-visning
- Stjernestøv, butikk og en planet man bygger på
- Tre vanskelighetsgrader: Lett (svaralternativer), Normal og Utfordrende

Alt man spiller alene ligger i én fil (`index.html`) uten avhengigheter. Fremgangen lagres i nettleseren (localStorage), per enhet.
Samarbeidsbrettene trenger serveren i `server/` (Node og [Colyseus](https://colyseus.io)).

## Samarbeid

Et brett er laget for et bestemt antall spillere og starter ikke før alle er med. Tårn, liv og resultat er felles. Hvert svar gir like mye energi til alle, men hver spiller har sin egen pott, som ingen andre ser eller kan bruke av.

Ingen kan klare det alene:

- Tårnene biter bare på skjoldene når laget har lagkraft. Den krever at flere har vært i gang de siste 45 sekundene.
- Bossen tar ikke skade før flere holder stjerneknappen inne samtidig.

Men ingen skal kunne få skylden for et tap:

- Spillet viser aldri hvem som svarte, bygget eller holdt knappen, bare tall for hele laget. Alle får like mye stjernestøv.
- Å prøve teller, også når svaret er feil. Er dere tre eller fire, klarer laget seg om én faller fra en stund.
- Når det er få liv igjen, hjelper stjernene laget, og hvert nytt forsøk blir litt lettere.

Den som lager spillet får en kode på fire tall, som de andre skriver inn. For å bruke TV: åpne spillet på TV-en, trykk «Vis samarbeidsbrett på TV» og velg brett. Spillerne skanner QR-koden, og mobilen eller nettbrettet blir kontrolleren.

- `coop/boards.js`: brett, farger og tårn (brukes av både server og nettleser)
- `coop/client.js`: lobby, kontroller, TV-visning og tegning
- `server/game.js`: reglene. `server/room.js`: rommet i Colyseus

Mister man kontakten eller frisker opp siden, kommer man inn igjen på samme plass. Koden vises under hele spillet og slipper også inn en annen enhet hvis en plass står ledig.

Serveren lagrer ingenting. Navn og figur finnes i minnet så lenge spillet varer. Nettleseren sier selv fra om et svar er riktig, så det er mulig å jukse.

## Kjøre lokalt

`npm ci --omit=optional && npm start`, og åpne http://localhost:8080. `npm test` kjører testene.
Uten samarbeid holder det å åpne `index.html` rett i nettleseren.

## Publisering

Hver push til `main` bygger imaget `ghcr.io/sirkro/mattespill:latest` (GitHub Actions, `.github/workflows/image.yml`).
Imaget bygges også på nytt hver mandag uten mellomlager, slik at rettelser i Alpine-pakkene kommer med. Det publiseres bare når oppstartstesten er grønn.
Spillet kjører på docker3 i hjemmelabben og vises på https://matte.mlo.no (oppsett i `sirkro/homelab`, `stacks/docker3-portainer/mattespill`).
Renovate i homelab-repoet lager en PR med ny versjon etter en endring her, og etter at den er merget er spillet oppdatert innen ca. 5 minutter.

## Test

`test/smoke.sh` starter imaget og sjekker at forsiden svarer med `index.html`, at det går an å lage et samarbeidsrom, at helsesjekken blir grønn og at containeren ikke kjører som root:

```sh
docker build -t mattespill:test .
test/smoke.sh mattespill:test
```
