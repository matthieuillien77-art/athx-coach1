// Versets du jour — Bible Louis Segond 1910 (domaine public).
// Choisis pour la force physique et mentale, le courage et la persévérance.
// « … » signale un extrait de verset.

import { diffDays } from "./dates";

export interface Verse {
  text: string;
  ref: string;
  theme: "Force" | "Courage" | "Persévérance" | "Combat" | "Confiance";
}

export const VERSES: Verse[] = [
  { theme: "Force", ref: "Philippiens 4:13", text: "Je puis tout par celui qui me fortifie." },
  { theme: "Persévérance", ref: "Ésaïe 40:31", text: "Mais ceux qui se confient en l'Éternel renouvellent leur force. Ils prennent le vol comme les aigles ; ils courent, et ne se lassent point, ils marchent, et ne se fatiguent point." },
  { theme: "Courage", ref: "Josué 1:9", text: "Ne t'ai-je pas donné cet ordre : Fortifie-toi et prends courage ? Ne t'effraie point et ne t'épouvante point, car l'Éternel, ton Dieu, est avec toi dans tout ce que tu entreprendras." },
  { theme: "Combat", ref: "1 Corinthiens 9:24", text: "Ne savez-vous pas que ceux qui courent dans le stade courent tous, mais qu'un seul remporte le prix ? Courez de manière à le remporter." },
  { theme: "Force", ref: "Psaume 18:33", text: "C'est Dieu qui me ceint de force, et qui me conduit dans la voie droite." },
  { theme: "Persévérance", ref: "Galates 6:9", text: "Ne nous lassons pas de faire le bien ; car nous moissonnerons au temps convenable, si nous ne nous relâchons pas." },
  { theme: "Force", ref: "Ésaïe 40:29", text: "Il donne de la force à celui qui est fatigué, et il augmente la vigueur de celui qui tombe en défaillance." },
  { theme: "Combat", ref: "2 Timothée 4:7", text: "J'ai combattu le bon combat, j'ai achevé la course, j'ai gardé la foi." },
  { theme: "Courage", ref: "2 Timothée 1:7", text: "Car ce n'est pas un esprit de timidité que Dieu nous a donné, mais un esprit de force, d'amour et de sagesse." },
  { theme: "Force", ref: "Habacuc 3:19", text: "L'Éternel, le Seigneur, est ma force ; il rend mes pieds semblables à ceux des biches, et il me fait marcher sur mes lieux élevés." },
  { theme: "Persévérance", ref: "Romains 5:3-4", text: "… sachant que l'affliction produit la persévérance, la persévérance la victoire dans l'épreuve, et cette victoire l'espérance." },
  { theme: "Confiance", ref: "Ésaïe 41:10", text: "Ne crains rien, car je suis avec toi ; ne promène pas des regards inquiets, car je suis ton Dieu ; je te fortifie, je viens à ton secours, je te soutiens de ma droite triomphante." },
  { theme: "Combat", ref: "Hébreux 12:1", text: "… rejetons tout fardeau, et le péché qui nous enveloppe si facilement, et courons avec persévérance dans la carrière qui nous est ouverte." },
  { theme: "Courage", ref: "1 Corinthiens 16:13", text: "Veillez, demeurez fermes dans la foi, soyez des hommes, fortifiez-vous." },
  { theme: "Force", ref: "Psaume 28:7", text: "L'Éternel est ma force et mon bouclier ; en lui mon cœur se confie, et je suis secouru." },
  { theme: "Persévérance", ref: "Proverbes 24:16", text: "Car sept fois le juste tombe, et il se relève." },
  { theme: "Courage", ref: "Deutéronome 31:6", text: "Fortifiez-vous et ayez du courage ! Ne craignez point et ne soyez point effrayés devant eux ; car l'Éternel, ton Dieu, marchera lui-même avec toi, il ne te délaissera point, il ne t'abandonnera point." },
  { theme: "Combat", ref: "Philippiens 3:13-14", text: "… oubliant ce qui est en arrière et me portant vers ce qui est en avant, je cours vers le but, pour remporter le prix de la vocation céleste de Dieu en Jésus-Christ." },
  { theme: "Force", ref: "Éphésiens 6:10", text: "Au reste, fortifiez-vous dans le Seigneur, et par sa force toute-puissante." },
  { theme: "Persévérance", ref: "Jacques 1:12", text: "Heureux l'homme qui supporte patiemment la tentation ; car, après avoir été éprouvé, il recevra la couronne de vie, que le Seigneur a promise à ceux qui l'aiment." },
  { theme: "Confiance", ref: "Psaume 27:1", text: "L'Éternel est ma lumière et mon salut : de qui aurais-je crainte ? L'Éternel est le soutien de ma vie : de qui aurais-je peur ?" },
  { theme: "Force", ref: "2 Corinthiens 12:9", text: "… ma grâce te suffit, car ma puissance s'accomplit dans la faiblesse." },
  { theme: "Combat", ref: "Colossiens 3:23", text: "Tout ce que vous faites, faites-le de bon cœur, comme pour le Seigneur et non pour des hommes." },
  { theme: "Courage", ref: "Psaume 31:25", text: "Fortifiez-vous et que votre cœur s'affermisse, vous tous qui espérez en l'Éternel !" },
  { theme: "Force", ref: "Néhémie 8:10", text: "… ne vous affligez pas, car la joie de l'Éternel sera votre force." },
  { theme: "Persévérance", ref: "Hébreux 12:11", text: "Il est vrai que tout châtiment semble d'abord un sujet de tristesse, et non de joie ; mais il produit plus tard pour ceux qui ont été ainsi exercés un fruit paisible de justice." },
  { theme: "Confiance", ref: "Romains 8:31", text: "… Si Dieu est pour nous, qui sera contre nous ?" },
  { theme: "Force", ref: "Exode 15:2", text: "L'Éternel est ma force et le sujet de mes louanges ; c'est lui qui m'a sauvé." },
  { theme: "Combat", ref: "Psaume 18:35", text: "Il exerce mes mains au combat, et mes bras tendent l'arc d'airain." },
  { theme: "Confiance", ref: "Proverbes 16:3", text: "Recommande à l'Éternel tes œuvres, et tes projets réussiront." },
  { theme: "Courage", ref: "Josué 1:7", text: "Fortifie-toi seulement et aie bon courage, en agissant fidèlement selon toute la loi que Moïse, mon serviteur, t'a prescrite…" },
  { theme: "Force", ref: "Psaume 46:2", text: "Dieu est pour nous un refuge et un appui, un secours qui ne manque jamais dans la détresse." },
  { theme: "Confiance", ref: "Matthieu 19:26", text: "… Aux hommes cela est impossible, mais à Dieu tout est possible." },
  { theme: "Persévérance", ref: "Psaume 73:26", text: "Ma chair et mon cœur peuvent se consumer : Dieu sera toujours le rocher de mon cœur et mon partage." },
  { theme: "Confiance", ref: "Psaume 121:1-2", text: "Je lève mes yeux vers les montagnes… D'où me viendra le secours ? Le secours me vient de l'Éternel, qui a fait les cieux et la terre." },
  { theme: "Combat", ref: "Psaume 144:1", text: "Béni soit l'Éternel, mon rocher, qui exerce mes mains au combat, mes doigts à la bataille !" },
  { theme: "Combat", ref: "1 Corinthiens 9:26-27", text: "Moi donc, je cours, non pas comme à l'aventure ; je frappe, non pas comme battant l'air. Mais je traite durement mon corps et je le tiens assujetti…" },
  { theme: "Combat", ref: "1 Corinthiens 9:25", text: "Tous ceux qui combattent s'imposent toute espèce d'abstinences, et ils le font pour obtenir une couronne corruptible ; mais nous, faisons-le pour une couronne incorruptible." },
  { theme: "Persévérance", ref: "Philippiens 3:13-14", text: "… oubliant ce qui est en arrière et me portant vers ce qui est en avant, je cours vers le but, pour remporter le prix de la vocation céleste de Dieu en Jésus-Christ." },
  { theme: "Force", ref: "Hébreux 12:12", text: "Fortifiez donc vos mains languissantes et vos genoux affaiblis." },
  { theme: "Combat", ref: "Psaume 18:30", text: "Avec toi je me précipite sur une troupe en armes, avec mon Dieu je franchis une muraille." },
  { theme: "Force", ref: "Psaume 18:40", text: "Tu me ceins de force pour le combat, tu fais plier sous moi mes adversaires." },
  { theme: "Confiance", ref: "Ésaïe 41:13", text: "Car je suis l'Éternel, ton Dieu, qui fortifie ta droite, qui te dis : Ne crains rien, je viens à ton secours." },
  { theme: "Courage", ref: "1 Chroniques 28:20", text: "Fortifie-toi, prends courage et agis ; ne crains point, et ne t'effraie point." },
  { theme: "Courage", ref: "Esdras 10:4", text: "Lève-toi, car cette affaire te regarde. Nous serons avec toi. Prends courage et agis." },
  { theme: "Courage", ref: "Juges 6:12", text: "L'Éternel est avec toi, vaillant héros !" },
  { theme: "Persévérance", ref: "2 Chroniques 15:7", text: "Vous donc, fortifiez-vous, et ne laissez pas vos mains s'affaiblir, car il y aura un salaire pour vos œuvres." },
  { theme: "Combat", ref: "Ecclésiaste 9:10", text: "Tout ce que ta main trouve à faire avec ta force, fais-le…" },
  { theme: "Persévérance", ref: "Proverbes 14:23", text: "Tout travail procure l'abondance, mais les paroles en l'air ne mènent qu'à la disette." },
  { theme: "Persévérance", ref: "Proverbes 4:25", text: "Que tes yeux regardent en face, et que tes paupières se dirigent devant toi." },
  { theme: "Force", ref: "Zacharie 4:6", text: "Ce n'est ni par la puissance ni par la force, mais c'est par mon esprit, dit l'Éternel des armées." },
  { theme: "Persévérance", ref: "Romains 12:11", text: "Ayez du zèle, et non de la paresse. Soyez fervents d'esprit. Servez le Seigneur." },
  { theme: "Persévérance", ref: "Hébreux 10:36", text: "Car vous avez besoin de persévérance, afin qu'après avoir accompli la volonté de Dieu, vous obteniez ce qui vous est promis." },
  { theme: "Persévérance", ref: "Jacques 1:2-3", text: "Mes frères, regardez comme un sujet de joie complète les diverses épreuves auxquelles vous pouvez être exposés, sachant que l'épreuve de votre foi produit la patience." },
  { theme: "Confiance", ref: "Psaume 118:6", text: "L'Éternel est pour moi, je ne crains rien : que peuvent me faire des hommes ?" },
  { theme: "Persévérance", ref: "Michée 7:8", text: "Ne te réjouis pas à mon sujet, mon ennemie ! Car si je suis tombé, je me relèverai…" },
  { theme: "Confiance", ref: "Romains 8:37", text: "Mais dans toutes ces choses nous sommes plus que vainqueurs par celui qui nous a aimés." },
  { theme: "Confiance", ref: "Psaume 23:4", text: "Quand je marche dans la vallée de l'ombre de la mort, je ne crains aucun mal, car tu es avec moi…" },
  { theme: "Confiance", ref: "Psaume 37:5", text: "Recommande ton sort à l'Éternel, mets en lui ta confiance, et il agira." },
  { theme: "Combat", ref: "Proverbes 21:31", text: "Le cheval est équipé pour le jour de la bataille, mais la délivrance appartient à l'Éternel." },
];

/** Un verset par jour, le même toute la journée, dans un ordre fixe. */
export function verseOfDay(date: string): Verse {
  const n = diffDays("2026-01-01", date);
  const i = ((n % VERSES.length) + VERSES.length) % VERSES.length;
  return VERSES[i];
}
