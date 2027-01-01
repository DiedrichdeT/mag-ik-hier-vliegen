# Mag ik hier vliegen?

Een kleine webapp die voor een plek in Nederland laat zien of je er met een C0-drone (open categorie, A1) mag vliegen.

- Plek kiezen via GPS, een lijst, coördinaten of de kaart.
- Vragen: hoogte, moment, mensen of wegen in de buurt, zicht.
- Uitkomst: groen, oranje of rood, met de redenen erbij.

De zones komen uit het officiële ED-318 zonebestand van het ministerie van IenW (versie 3.8, geldig 26-11-2026 t/m 31-12-2027), omgezet met `tools/prep_zones.py`.

Dit is een hulpmiddel, geen juridisch advies. De GoDrone-kaart van LVNL blijft leidend. Tijdelijke verboden (NOTAM) staan niet in het bestand.

Kaart: Leaflet, met tegels van OpenStreetMap (© OpenStreetMap-bijdragers).
