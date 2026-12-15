# HandyBau

Eine schlanke, dependencyfreie Entwicklungsfassung der HandyBau-Oberfläche.

## Starten

```sh
npm start
```

Danach `http://127.0.0.1:4173` im Browser auf demselben PC öffnen. Für ein Handy im selben WLAN die IPv4-Adresse des PCs verwenden, zum Beispiel `http://192.168.1.23:4173`. Die Anwendung legt beim ersten Aufruf keine Beispielinhalte an. Datensätze und Unternehmenseinstellungen bleiben im `localStorage` des jeweiligen Browsers erhalten.

Die Workflow-Smoke-Tests startest du mit `npm test`.

## Daten

Die Daten liegen lokal im Browser unter `handybau.data.v1`. Zum Zurücksetzen kann dieser Eintrag in den Entwicklertools unter Application/Storage gelöscht werden. Die lokale Entwicklungsfassung enthält keine Benutzeranmeldung, kein serverseitiges Backend und keine echte mandantenfähige Zugriffskontrolle.
