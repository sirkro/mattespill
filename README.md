# Stjernebyggerne – mattespill

Et mattespill i nettleseren for 1.–7. klasse. Oppgavene følger kompetansemålene i læreplanen i matematikk (MAT01-06).

- Vanlige runder med 10 oppgaver og en bossoppgave
- Tårnforsvar med fire brett, der riktige svar gir energi til tårn
- Stjernestøv, butikk og en planet man bygger på
- Tre vanskelighetsgrader: Lett (svaralternativer), Normal og Utfordrende

Spillet er én fil (`index.html`) uten avhengigheter. Fremgangen lagres i nettleseren (localStorage), per enhet.

## Kjøre lokalt

Åpne `index.html` i en nettleser, eller server mappen med en hvilken som helst statisk webserver.

## Publisering

Hver push til `main` bygger imaget `ghcr.io/sirkro/mattespill:latest` (GitHub Actions, `.github/workflows/image.yml`).
Imaget bygges også på nytt hver mandag uten mellomlager, slik at rettelser i Alpine-pakkene kommer med. Det publiseres bare når oppstartstesten er grønn.
Spillet kjører på docker3 i hjemmelabben og vises på https://matte.mlo.no (oppsett i `sirkro/homelab`, `stacks/docker3-portainer/mattespill`).
Renovate i homelab-repoet lager en PR med ny versjon etter en endring her, og etter at den er merget er spillet oppdatert innen ca. 5 minutter.

## Test

`test/smoke.sh` starter imaget og sjekker at forsiden svarer med `index.html`, at helsesjekken blir grønn og at containeren ikke kjører som root:

```sh
docker build -t mattespill:test .
test/smoke.sh mattespill:test
```
