import { getPrismaClient } from "../lib";

const getPrisma = () => getPrismaClient() as any;

class GalleryModel {
  static async create({ imgName, imgLink }: { imgName: string; imgLink: string }) {
    return await getPrisma().gallery.create({
      data: {
        img_name: imgName,
        img_link: imgLink,
      },
    });
  }

  static async findAll() {
    return await getPrisma().gallery.findMany({
      orderBy: { created_at: "desc" },
    });
  }

  static async findById(id: string) {
    return await getPrisma().gallery.findUnique({
      where: { id },
    });
  }

  static async update(id: string, data: { imgName?: string; imgLink?: string }) {
    const updateData: Record<string, string> = {};
    if (data.imgName !== undefined) {updateData.img_name = data.imgName;}
    if (data.imgLink !== undefined) {updateData.img_link = data.imgLink;}

    return await getPrisma().gallery.update({
      where: { id },
      data: updateData,
    });
  }

  static async delete(id: string) {
    return await getPrisma().gallery.delete({
      where: { id },
    });
  }
}

export default GalleryModel;
