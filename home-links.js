// Страницы, на которые опираются советы для семьи (home.js). Все открыты и прочитаны.
export const CPSC = 'CPSC, 12 Safety Devices', NHS = 'NHS, Baby and toddler safety', FALLS = 'CAPT, Falls', CORDS = 'CAPT, Blind cords', VCA = 'VCA Animal Hospitals', RSPCA = 'RSPCA, Dogs';
export const PDSA = 'PDSA, Cats', CATS = 'Cats Protection', SNAKE = 'ASPCA, Snake Plant', FIG = 'ASPCA, Fig', PALM = 'ASPCA, Parlor Palm', SPIDER = 'ASPCA, Spider Plant', MEDLINE = 'MedlinePlus, Preventing falls', ODPHP = 'MyHealthfinder, Falls';
export const HOME_LINKS = [
  [CPSC, 'https://www.cpsc.gov/safety-education/safety-guides/kids-and-babies/childproofing-your-home-12-safety-devices-protect'],
  [NHS, 'https://www.nhs.uk/baby/first-aid-and-safety/safety/baby-and-toddler-safety/'], [FALLS, 'https://capt.org.uk/falls/'], [CORDS, 'https://capt.org.uk/blind-cords/'],
  [VCA, 'https://vcahospitals.com/know-your-pet/pet-health-articles/creating-a-comfortable-home-for-your-mobility-compromised-dog'], [RSPCA, 'https://www.rspca.org.uk/adviceandwelfare/pets/dogs/environment'],
  [PDSA, 'https://www.pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/kittens-cats/ideal-environment-for-cats'], [CATS, 'https://cats.org.uk/cats-blog/how-to-create-cat-friendly-home'],
  ...[[SNAKE, 'snake-plant'], [FIG, 'fig'], [PALM, 'parlor-palm'], [SPIDER, 'spider-plant']].map(([k, v]) => [k, `https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/${v}`]),
  [MEDLINE, 'https://medlineplus.gov/ency/patientinstructions/000052.htm'], [ODPHP, 'https://odphp.health.gov/myhealthfinder/healthy-living/safety/lower-your-risk-falling'],
];
