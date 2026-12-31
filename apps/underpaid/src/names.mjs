// Every seat gets a name made from its sealed pay, the same on every screen.
// People read them out to each other to find a seat nobody owns.
const FIRST = "Amber Autumn Bold Brave Bright Brisk Bronze Calm Cedar Clever Cloudy Copper Coral Crisp Dapper Eager Early Fancy Fern Frosty Gentle Ginger Golden Grand Hazel Honest Humble Indigo Ivory Jade Jolly Keen Kind Lemon Lively Lucky Lunar Maple Mellow Merry Mighty Misty Nimble Noble Olive Patient Pepper Plucky Polite Proud Quiet Rapid Rosy Royal Rusty Silver Snowy Steady Sunny Swift Tidy Velvet Warm Witty".split(" ");
const SECOND = "Badger Beaver Bison Bobcat Camel Canary Cheetah Cobra Condor Cougar Coyote Crane Dolphin Donkey Eagle Falcon Ferret Finch Fox Gecko Giraffe Goose Hamster Hare Hawk Hedgehog Heron Hippo Jackal Jaguar Koala Lemur Leopard Lion Lizard Llama Lobster Magpie Marmot Meerkat Moose Newt Octopus Ostrich Otter Owl Panda Panther Parrot Pelican Penguin Puffin Rabbit Raccoon Raven Robin Seal Sparrow Stork Swan Tiger Toucan Walrus Zebra".split(" ");

export const seatName = (sealedPay) => `${FIRST[Number(sealedPay % 64n)]} ${SECOND[Number((sealedPay / 64n) % 64n)]}`;

/** Names that more than one seat has. Rare by chance, so worth a warning. */
export const sharedNames = (names) => [...new Set(names.filter((name, index) => names.indexOf(name) !== index))];
