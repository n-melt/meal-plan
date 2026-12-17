// Component headings inferred from the stored recipe methods and ingredient order.
// Stable ingredient IDs keep duplicated ingredients in their respective components.
// Display-only: never split, duplicate, or modify ingredient quantities.
const componentRanges={
 R001:[[1,6,'Chicken and seasoning']],
 R002:[[7,23,'Chicken stew'],[24,24,'Garnish']],
 R003:[[25,28,'Vegetables'],[29,36,'Shared oil and seasoning'],[37,37,'Chicken']],
 R004:[[38,45,'Roasted vegetables'],[46,54,'Seasoned chicken']],
 R005:[[55,62,'Stir-fry sauce'],[63,69,'Chicken and vegetables']],
 R006:[[70,80,'Pesto chicken and vegetables']],
 R007:[[81,89,'Chicken and rice soup'],[90,91,'Egg-lemon mixture'],[92,94,'Seasoning and garnish']],
 R008:[[95,102,'Fajita seasoning'],[103,107,'Chicken and peppers'],[108,110,'To serve']],
 R009:[[111,126,'Chicken and gravy'],[127,135,'Dumplings']],
 R010:[[136,143,'Chicken and adobo marinade']],
 R011:[[144,150,'Spice mixture'],[151,157,'Chicken tikka masala'],[158,159,'To serve']],
 R012:[[160,165,'Chicken cutlets'],[166,172,'Marsala mushroom sauce']],
 R013:[[173,175,'Lemon-pepper chicken'],[176,180,'Orzo and feta']],
 R014:[[181,190,'Breaded chicken'],[191,193,'Sauce and topping']],
 R015:[[194,202,'Chicken and yogurt marinade']],
 R016:[[203,211,'Shawarma chicken and marinade'],[212,215,'Yogurt sauce'],[216,220,'Wraps and vegetables']],
 R017:[[221,228,'Glazed chicken']],
 R018:[[229,230,'Smoked chicken']],
 R019:[[231,238,'Chimichurri'],[239,240,'Chicken'],[241,246,'Roasted vegetables'],[247,247,'To serve']],
 R020:[[248,260,'Creamy pesto chicken pasta']],
 R021:[[261,268,'Chicken and vegetables'],[269,271,'Pan sauce']],
 R022:[[272,274,'Jerk chicken'],[275,283,'Creamy pasta'],[284,285,'To serve']],
 R023:[[286,298,'Jerk marinade'],[299,299,'Chicken'],[300,301,'Smoking aromatics']],
 R024:[[302,308,'Chicken and teriyaki marinade']],
 R025:[[309,309,'Shared oil'],[310,316,'Marinated chicken'],[317,317,'Potato fries'],[318,325,'Wraps and toppings'],[326,331,'Pistachio goddess sauce']],
 R026:[[332,342,'Chicken Marbella and marinade'],[344,344,'To serve']],
 R027:[[345,352,'Chipotle-honey chicken']],
 R029:[[353,357,'Coconut pomegranate rice'],[358,374,'Thai peanut chicken curry'],[375,375,'To serve']],
 R030:[[376,383,'Chicken and marinade'],[384,387,'Stir-fry aromatics'],[388,388,'To serve']],
 R031:[[389,393,'Chicken and marinade'],[394,398,'Kung pao sauce'],[400,406,'Stir-fry and peanuts']],
 R032:[[407,415,'Sesame-orange dressing'],[416,417,'Crispy wontons'],[418,425,'Chicken salad']],
 R033:[[426,434,'Dressing'],[435,443,'Wraps and filling']],
 R034:[[444,457,'Chicken meatballs and shared seasonings'],[458,459,'Tomato sauce'],[460,460,'Spaghetti']],
 R035:[[461,471,'Chicken and marinade'],[472,484,'Curry sauce and vegetables'],[485,485,'Rice']],
 R036:[[486,492,'Seasoned fries'],[493,500,'Chicken meatballs'],[501,504,'Pita bowls and toppings'],[505,509,'Avocado sauce']],
 R037:[[510,519,'Chicken souvlaki'],[520,526,'Bowls and accompaniments'],[527,531,'Garlic fries']],
 R038:[[532,541,'Yogurt-marinated chicken'],[542,546,'Cucumber-avocado salad'],[547,552,'Bowls and toppings'],[553,558,'Tahini sauce']],
 R039:[[559,567,'Seasoned chicken'],[568,571,'Kale salad'],[572,573,'To serve'],[574,579,'Tahini-feta sauce']],
 R040:[[580,590,'Lemon chicken'],[591,597,'Bowls and toppings'],[598,599,'Sizzled mint oil'],[600,605,'Goddess yogurt sauce']],
 R041:[[606,615,'Shared dressing and marinade'],[616,616,'Chicken'],[617,625,'Orzo bowls and toppings']],
 R042:[[626,632,'Chicken tinga filling'],[633,637,'Taquitos and toppings'],[638,643,'Lime-avocado crema']],
 R043:[[644,653,'Avocado ranch'],[654,664,'Fajita wraps and filling']],
 R044:[[665,672,'Chicken enchilada base'],[673,679,'Street corn filling and tortillas'],[680,685,'Finishing toppings']],
 R045:[[686,698,'Salsa verde chicken'],[699,703,'Tacos and toppings']],
 R046:[[704,707,'Chicken'],[708,725,'Spiced rice and aromatics'],[727,731,'Toasted nuts and raisins'],[732,733,'To serve']],
 R047:[[734,746,'Spiced chicken and potatoes'],[747,748,'To serve']],
 R048:[[749,758,'Chicken broth and aromatics'],[759,768,'Chicken meatballs'],[769,769,'To serve']],
 R049:[[770,780,'Mango-cucumber salad'],[781,785,'Crispy chicken'],[786,788,'Chili garlic butter'],[789,789,'Rice']],
 R050:[[790,799,'Thai green curry'],[800,800,'To serve']],
 R051:[[801,807,'Cucumber pickle'],[808,813,'Thai yellow chicken curry']],
 R052:[[814,821,'Southern Thai dry curry'],[822,823,'To serve']],
 R053:[[824,827,'Coconut pomegranate rice'],[828,837,'Pumpkin chicken curry'],[838,840,'Chili garlic butter']],
 R054:[[841,846,'Spiced cashews and shared oil/honey'],[847,858,'Sesame basil chicken and sauce'],[859,859,'Rice']],
 R055:[[860,865,'Honey-mustard dressing'],[866,866,'Chicken'],[867,870,'Croutons and vegetables']],
 R056:[[871,881,'Marinated chicken and shared seasonings'],[882,887,'Butter chicken sauce'],[888,889,'To serve']],
 R057:[[890,899,'Marinated chicken and shared seasonings'],[900,908,'Butternut squash sauce']],
 R058:[[909,911,'Cashew-cilantro sauce and shared onion'],[912,916,'Chicken curry']],
 R059:[[917,931,'Pumpkin butter chicken'],[932,934,'Sesame finish'],[935,936,'To serve'],[937,939,'Spiced brown butter']],
 R060:[[940,950,'Teriyaki chicken and sauce'],[951,952,'Rice and eggs'],[953,957,'Quick-pickled vegetables']],
 R061:[[958,963,'Chicken and teriyaki sauce']],
 R063:[[964,971,'Turmeric chicken and bok choy'],[972,978,'Coconut curry broth'],[979,979,'Noodles'],[980,982,'To serve']],
 R064:[[983,995,'Sweet Thai basil chicken'],[996,997,'Rice and mango']],
 R065:[[998,1003,'Seasoned chicken and shared oil'],[1004,1007,'Black pepper glaze'],[1008,1008,'Rice noodles'],[1009,1013,'Stir-fry vegetables and finish'],[1014,1016,'Garlic noodle sauce']],
 R066:[[1017,1019,'Naan dough']],
 R067:[[1020,1038,'Lemony pesto chicken noodle soup'],[1039,1041,'Garnish']],
 R068:[[1042,1053,'Garam masala chicken curry']],
 R069:[[1054,1070,'White chicken chili'],[1071,1074,'To serve']]
};
export function groupRecipeIngredients(recipe,rows){
 const groups=new Map();
 // Preserve source order within a component; newly reserved ingredients go last.
 const ordered=[...rows].sort((a,b)=>a.extraOnly!==b.extraOnly?(a.extraOnly?1:-1):String(a.id).localeCompare(String(b.id)));
 for(const row of ordered){
  const number=/^I(\d+)$/.exec(row.id)?.[1],range=number&&componentRanges[recipe.id]?.find(([start,end])=>Number(number)>=start&&Number(number)<=end);
  const name=row.extraOnly?'Shared preparation for other meals':range?.[2]||(row.use==='Serving accompaniment'?'To serve':row.use==='Optional'?'Optional ingredients':'Main ingredients');
  if(!groups.has(name))groups.set(name,[]);groups.get(name).push(row);
 }
 return [...groups].map(([name,items])=>({name,items}));
}
