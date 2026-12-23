# World artwork

Signs, road paint and building shapes are original procedural work for WindWay. The photographs below were prepared for the game by the scripts in `tools/bake`.

| What | Source | Licence |
| --- | --- | --- |
| Skies: Kloofendal 48d Partly Cloudy, Kloofendal Misty Morning, Sunflowers, Table Mountain 1 and 2 (pure sky versions) | [Poly Haven](https://polyhaven.com) | CC0 |
| Ground, road, wall and roof surfaces: Leafy Grass, Forest Ground 04, Rock Face 03, Snow 02, Cobblestone Floor 08, Gravel Floor, Forest Leaves 02, Asphalt 02, Clean Asphalt, Concrete Wall 008, Brick Wall 003, Castle Wall Slates, Weathered Brown Planks, Plastered Wall 04, Corrugated Iron 02, Roof Tiles, Roof Slates 03 | [Poly Haven](https://polyhaven.com) | CC0 |
| Shape of the distant mountains | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen; includes SRTM data courtesy of the U.S. Geological Survey and swisstopo data) | Open data, attribution |
| Colour of the distant mountains | [Sentinel-2 cloudless 2016](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Trees, plants, spectators, windows, shopfronts and doors | Generated pictures made for WindWay | Same as this project |

The mountain pictures were ray traced from the elevation data, coloured with the satellite pictures, and changed to fit the game's light.

The implementation uses Three.js primitives and its RoundedBoxGeometry addon under the Three.js MIT licence.
