const makeIcon = (base: string) => ({
  src: `${base}=s20`,
  srcSet: `${base}=s40 2x`,
});

export const DATA_SAFETY_ICONS = {
  share: makeIcon(
    "https://play-lh.googleusercontent.com/iFstqoxDElUVv4T3KxkxP3OTcuFvWF5ZQQjT7aIxy4n2uaVigCCykxeG6EZV9FQ10X1itPj1oORm"
  ),

  cloud: makeIcon(
    "https://play-lh.googleusercontent.com/12USW7aflgz466ifDehKTnMoAep_VHxDmKJ6jEBoDZWCSefOC-ThRX14Mqe0r8KF9XCzrpMqJts"
  ),

  lock: makeIcon(
    "https://play-lh.googleusercontent.com/W5DPtvB8Fhmkn5LbFZki_OHL3ZI1Rdc-AFul19UK4f7np2NMjLE5QquD6H0HAeEJ977u3WH4yaQ"
  ),

  trash: makeIcon(
    "https://play-lh.googleusercontent.com/ohRyQRA9rNfhp7xLW0MtW1soD8SEX45Oec7MyH3FaxtukWUG_6GKVpvh3JiugzryLi7Bia02HPw"
  ),
} as const;

export type DataSafetyItem = {
  icon: { src: string; srcSet: string };
  text: string;
  sub?: string;
};

export const DATA_SAFETY_ITEMS: DataSafetyItem[] = [
  {
    icon: DATA_SAFETY_ICONS.share,
    text: "This app may share these data types with third parties",
    sub: "Device or other IDs",
  },

  {
    icon: DATA_SAFETY_ICONS.cloud,
    text: "This app may collect these data types",
    sub: "Location, Personal info and 3 others",
  },

  {
    icon: DATA_SAFETY_ICONS.lock,
    text: "Data is encrypted in transit",
  },

  {
    icon: DATA_SAFETY_ICONS.trash,
    text: "You can request that data be deleted",
  },
];
