import { useMemo } from 'react'
import { App, Upload } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { uploadBorrowIdentityProof } from 'entities/borrow'

const MAX_SIZE = 5 * 1024 * 1024
const ACCEPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

export const IdentityProofUpload = ({ value, onChange, disabled }) => {
  const { message } = App.useApp()

  const fileList = useMemo(() => {
    if (!value) {
      return []
    }
    return [
      {
        uid: 'identity-proof',
        name: '身份证明',
        status: 'done',
        url: value,
      },
    ]
  }, [value])

  const beforeUpload = (file) => {
    if (!ACCEPT_TYPES.includes(file.type)) {
      message.error('仅支持 jpg、png、webp、gif 图片')
      return Upload.LIST_IGNORE
    }
    if (file.size > MAX_SIZE) {
      message.error('图片大小不能超过 5MB')
      return Upload.LIST_IGNORE
    }
    return true
  }

  const customRequest = async ({ file, onSuccess, onError }) => {
    try {
      const url = await uploadBorrowIdentityProof(file)
      onChange?.(url)
      message.success('身份证明已上传')
      onSuccess?.(url)
    } catch (e) {
      message.error(e?.message || '上传失败')
      onError?.(e)
    }
  }

  return (
    <div>
      <Upload
        listType="picture-card"
        accept="image/jpeg,image/png,image/webp,image/gif"
        maxCount={1}
        fileList={fileList}
        beforeUpload={beforeUpload}
        customRequest={customRequest}
        disabled={disabled}
        onRemove={() => {
          onChange?.(undefined)
          return true
        }}
        showUploadList={{ showPreviewIcon: true, showRemoveIcon: !disabled }}
      >
        {fileList.length >= 1 ? null : (
          <div>
            <PlusOutlined />
            <div style={{ marginTop: 8 }}>上传</div>
          </div>
        )}
      </Upload>
    </div>
  )
}
