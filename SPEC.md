# Caméras publiques de France : cahier des charges (prototype)

## Objectif
Pendant la préparation d'un poser hélico, choisir un lieu et voir les caméras publiques autour, pour juger l'activité sur zone et la météo réelle. C'est un bonus de sécurité : une image ne remplace pas une reconnaissance.

L'appli est autonome. Elle rejoindra Prep Poser seulement si elle se montre utile.

## Périmètre v1
- France métropolitaine, Corse comprise. DOM-TOM plus tard.
- Lieu choisi par recherche, coordonnées, position du téléphone ou appui sur la carte.
- Les 10 caméras les plus proches, triées par distance, dans un rayon réglable (10 km par défaut).
- Direct ou image espacée, nette ou floutée : tout est accepté.
- Utilisable sur téléphone Android.
- Viser le maximum de sources.

## Règles
- Uniquement des caméras diffusées volontairement par leur exploitant.
- Respecter les conditions de chaque source : image dans l'appli si c'est permis, sinon lien vers l'exploitant.
- Afficher l'heure de l'image quand la source la donne, sinon dire qu'elle n'est pas donnée.
- Sans caméra ou sans image : « aucune info ». Ne jamais laisser croire que la zone est libre.
- N'ajouter une source que si ses liens ont été testés et mènent droit à une image, une vidéo ou un lecteur.
- Signaler les positions approximatives.
- Ne jamais reprendre la vidéosurveillance (gares, RER, centres commerciaux, rues), même accessible.
- Écarter une caméra servie par une adresse personnelle (IP brute, DNS dynamique) : rien ne prouve qu'elle est publiée volontairement.
- Ne pas relire la base SpotAiR automatiquement sans clé d'API. Avec une clé : une lecture par jour au plus.
- Aucune clé secrète dans le code : la clé Windy reste sur l'appareil.

## Sources
| Source | Caméras au 29/12/2026 | Conditions | Affichage | État |
|---|---|---|---|---|
| Bison Futé (État, autoroutes) | 260 | Reproduction interdite sans accord, liens autorisés | Lien direct vers la vidéo | Les 259 liens testés : 224 vidéos et 35 images, toutes datées du jour |
| Métropole de Lyon | 15 | Licence Ouverte 2.0 | Image | Testé |
| Loire-Atlantique | 5 | Licence Ouverte 2.0 | Image | Testé |
| Orléans Métropole | 6 | Liste en Licence Ouverte 2.0 ; images hébergées par Skaping, droits à confirmer | Lien vers le lecteur Skaping | Pages testées ; les 10 caméras de déchetteries répondent 404 et sont retirées |
| Inforoute 05 (Hautes-Alpes) | 49 à 50 | Non trouvées | Lien direct vers l'image | 76 caméras testées : 49 montrent une image, 27 répondent « Non autorisé » et sont écartées. Contrôle refait chaque jour |
| [Vision-Environnement](https://www.vision-environnement.com/livecams/mentions-legales.php) | environ 245 | Reproduction, intégration et extraction d'images sur accord écrit ; rien contre les liens | Lien vers le lecteur plein écran | Relevé du 29/12/2026. Date de l'image contrôlée à chaque collecte ; flux arrêtés écartés |
| [Viewsurf](https://viewsurf.com/mentions-legales) | environ 127 | Reproduction sur accord ; rien contre les liens | Lien vers la page de la webcam | Date de la dernière vidéo contrôlée à chaque collecte. Corrigé le 29/12/2026 : la date des webcams voisines était prise en compte ; 28 webcams arrêtées ou sans date vérifiable ont été retirées. Positions approximatives |
| [Météo Centre - Val de Loire](https://www.meteo-centre.fr/mentions-legales) | environ 26 | Tous droits réservés ; rien contre les liens | Lien vers la page de la webcam | Date de la dernière image contrôlée à chaque collecte |
| Villes et clubs (aérodromes, villes, ports, stations météo, SolarCam) | environ 85, dont 50 vues sur 31 aérodromes | Tous droits réservés ou non précisé | Lien direct vers l'image, ou vers le lecteur | Une par une le 29/12/2026, puis à chaque collecte. Date contrôlée quand le site la donne. Trois aérodromes de l'Orne ne répondent pas à notre robot : ils sont gardés, car l'heure est inscrite sur l'image, et l'appli le dit |
| [Webcam-HD](https://www.webcam-hd.com/) (stations, villages, cols) | 140 | Tous droits réservés | Lien vers le lecteur | 140 sur 140 à jour. Date de l'image contrôlée à chaque collecte. Positions souvent approximatives |
| [Roundshot](https://www.roundshot.com/) | 13 | Images aux propriétaires des caméras | Lien vers le panorama à 360° | 13 sur 13 à jour, date contrôlée à chaque collecte |
| [Département de la Drôme](https://inforoutes.ladrome.fr/) | 13 | Liens autorisés | Lien direct vers l'image | 13 sur 13 répondent. Le serveur redate les images : leur âge réel n'est pas vérifiable |
| [Département des Alpes-Maritimes](https://www.inforoutes06.fr/) | 12 | Reproduction sur demande ; rien contre les liens | Lien direct vers l'image | 12 sur 12 à jour. Positions tirées d'OpenStreetMap (ODbL). 85 autres caméras sans position : à demander |
| [Luxembourg (CITA)](https://data.public.lu/en/datasets/cita-cameras-autoroute) | 46 | Positions en CC0 ; rien de précisé pour les images | Lien direct vers l'image | Bande de 10 km le long de la frontière. 7 caméras sur 53 affichent « momentanément indisponible » et sont écartées |
| Skaping | environ 32, en plus de celles de SpotAiR | Tous droits réservés ; diffusion sur un autre site à demander à Skaping | Lien vers le lecteur | Son index public est relu chaque jour : les nouvelles webcams françaises à jour s'ajoutent seules |
| [SpotAiR Webcams Database](https://webcams.spotair.mobi/legal.php) | nombre variable, voir l'appli | Positions et liens sous [ODbL 1.0](http://opendatacommons.org/licenses/odbl/1.0/) ; images à leurs exploitants (Skaping, Trinum, Cam-Aéro, Fripon, clubs, communes) | Lien direct vers l'image ou le lecteur | Relevé fixe du 29/12/2026 (`data-src/spotair.json`, redistribué sous ODbL). Chaque image est testée à chaque collecte, seules les récentes sont gardées |
| Windy | selon le lieu | Clé gratuite, mention et lien obligatoires, images valables 10 min | Image, et lecteur Windy pour agrandir | Clé testée en réel ; agrandissement testé en simulation |

Retirée : OpenStreetMap (29/12/2026). Mesure sur 10 agglomérations : 14 liens, dont 7 montrent une image, 4 sont hors-sujet (pharmacie, capteurs de vent) et 3 ne répondent pas ; 3 agglomérations n'ont aucun lien. Sur les 7 bons, 5 étaient déjà dans l'appli et les 2 autres y ont été ajoutés à la main.

Étudiées et non ajoutées (29/12/2026) :
- Autoroutes : 95 caméras de sociétés concessionnaires sont déjà dans la liste de Bison Futé. Les 12 webcams du site de Sanef y figurent déjà. Vinci interdit la reprise et les liens sans accord écrit. Le site de l'ASFA (autoroutes.fr) n'a pas pu être lu.
- Isère (itinisere.fr), retirée après relecture : accord écrit exigé, même pour un simple lien. Remise possible dès l'accord.
- Haute-Savoie (inforoute74.fr) et Hautes-Pyrénées (inforoute.ha-py.fr) : leurs mentions légales exigent un accord préalable, même pour un simple lien.
- Alpes-de-Haute-Provence (41 caméras), Gard (16), Jura (15), Haute-Loire (20), Lozère (29), Moselle (43) : accord écrit exigé, même pour un simple lien.
- Corse : le site routier de la collectivité bloque nos accès, on ne le contourne pas. À demander.
- Ponts d'Oléron et de Ré : le Département a des cartes de caméras, mais pas de lien direct vers chaque image. À demander.
- Paris, Rennes, Strasbourg, Bordeaux, Toulouse, Grenoble : aucun jeu ouvert d'images de caméras trouvé.
- Savoie (savoie-route.fr) : site illisible depuis l'outil de collecte (certificat incomplet).

Passage de « lien » à « image » étudié le 29/12/2026 : aucune source encore en lien ne l'autorise clairement. Cas à clarifier : Orléans (liste ouverte, images Skaping) et DIR Centre-Est (son site autorise la reproduction non lucrative avec mention de la source, mais interdit l'imbrication et fournit les vidéos sur demande).

Inventaire complet des pistes, avec droits et tests : [SOURCES.md](SOURCES.md).

## Hors périmètre
Caméras privées ou sans mot de passe, vidéoprotection, prévisions météo (à revoir plus tard), avions, bateaux, globe 3D, comptes, alertes.
